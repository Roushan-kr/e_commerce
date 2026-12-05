import type { CartIdentity } from '@ecommerce/commerce';
import {
  type Database,
  type ShipmentStatus,
  and,
  asc,
  eq,
  inArray,
  merchantOrders,
  merchants,
  ndrRecords,
  orders,
  shipmentEvents,
  shipments,
  shippingWebhookEvents,
} from '@ecommerce/db';
import { getShippingProviderByName } from './rates';
import { ALLOWED_SHIPMENT_TRANSITIONS, ShippingError, type ShippingProvider } from './types';

export async function recordShipmentTrackingEvent(
  db: Database,
  input: {
    shipmentId: string;
    providerEventId: string;
    eventType: string;
    status: ShipmentStatus;
    description: string;
    location?: string;
    eventTimestamp?: Date;
    ndrReasonCode?: string;
    ndrReasonDescription?: string;
  },
) {
  return db.transaction(async (tx) => {
    const [shipment] = await tx
      .select()
      .from(shipments)
      .where(eq(shipments.id, input.shipmentId))
      .limit(1);

    if (!shipment) {
      throw new ShippingError('NOT_FOUND', 404, 'Shipment not found');
    }

    const insertedEvent = await tx
      .insert(shipmentEvents)
      .values({
        shipmentId: shipment.id,
        providerEventId: input.providerEventId,
        eventType: input.eventType,
        status: input.status,
        description: input.description,
        location: input.location ?? null,
        eventTimestamp: input.eventTimestamp ?? new Date(),
        rawEventReference: input.providerEventId,
      })
      .onConflictDoNothing({
        target: [shipmentEvents.shipmentId, shipmentEvents.providerEventId],
      })
      .returning();

    if (insertedEvent.length === 0) {
      return { duplicate: true, appliedTransition: false, shipment };
    }

    // Only advance shipment status if transition is explicitly allowed
    const allowed = ALLOWED_SHIPMENT_TRANSITIONS[shipment.status] ?? [];
    if (!allowed.includes(input.status)) {
      return { duplicate: false, appliedTransition: false, shipment };
    }

    const now = new Date();
    const [updated] = await tx
      .update(shipments)
      .set({
        status: input.status,
        ...(input.status === 'picked_up' && !shipment.shippedAt ? { shippedAt: now } : {}),
        ...(input.status === 'delivered' ? { deliveredAt: now } : {}),
        ...(input.status === 'cancelled' ? { cancelledAt: now } : {}),
        updatedAt: now,
      })
      .where(eq(shipments.id, shipment.id))
      .returning();

    if (input.status === 'ndr' || input.status === 'delivery_failed') {
      await tx.insert(ndrRecords).values({
        shipmentId: shipment.id,
        providerReference: input.providerEventId,
        reasonCode: input.ndrReasonCode ?? 'DELIVERY_ATTEMPT_FAILED',
        reasonDescription: input.ndrReasonDescription ?? input.description,
        status: 'open',
      });
    }

    return { duplicate: false, appliedTransition: true, shipment: updated ?? shipment };
  });
}

export async function processShippingWebhook(
  db: Database,
  input: {
    providerName: 'mock' | 'shiprocket';
    rawBody: string;
    headers: Record<string, string | undefined>;
    provider?: ShippingProvider;
  },
) {
  const provider = input.provider ?? getShippingProviderByName(input.providerName);
  const signatureValid = await provider.verifyWebhookSignature({
    rawBody: input.rawBody,
    headers: input.headers,
  });

  if (!signatureValid) {
    throw new ShippingError('INVALID_SIGNATURE', 401, 'Invalid shipping webhook signature');
  }

  const parsed = await provider.parseWebhookEvent(input.rawBody);

  const inserted = await db
    .insert(shippingWebhookEvents)
    .values({
      provider: provider.name,
      providerEventId: parsed.providerEventId,
      eventType: parsed.eventType,
      payload: parsed.rawPayload,
      signatureVerified: true,
      processingStatus: 'received',
    })
    .onConflictDoNothing({
      target: [shippingWebhookEvents.provider, shippingWebhookEvents.providerEventId],
    })
    .returning();

  if (inserted.length === 0) {
    return { status: 'duplicate' as const, eventId: parsed.providerEventId };
  }

  const inboxRow = inserted[0]!;

  const [shipment] = parsed.awbCode
    ? await db.select().from(shipments).where(eq(shipments.awbCode, parsed.awbCode)).limit(1)
    : parsed.providerShipmentId
      ? await db
          .select()
          .from(shipments)
          .where(eq(shipments.providerShipmentId, parsed.providerShipmentId))
          .limit(1)
      : [];

  if (!shipment) {
    await db
      .update(shippingWebhookEvents)
      .set({ processingStatus: 'ignored', processedAt: new Date() })
      .where(eq(shippingWebhookEvents.id, inboxRow.id));
    return { status: 'ignored' as const, eventId: parsed.providerEventId };
  }

  await recordShipmentTrackingEvent(db, {
    shipmentId: shipment.id,
    providerEventId: parsed.providerEventId,
    eventType: parsed.eventType,
    status: parsed.status,
    description: parsed.description,
    location: parsed.location,
    eventTimestamp: parsed.eventTimestamp,
    ndrReasonCode: parsed.ndrReasonCode,
    ndrReasonDescription: parsed.ndrReasonDescription,
  });

  await db
    .update(shippingWebhookEvents)
    .set({ processingStatus: 'processed', processedAt: new Date() })
    .where(eq(shippingWebhookEvents.id, inboxRow.id));

  return { status: 'processed' as const, eventId: parsed.providerEventId };
}

export async function getOrderTrackingForCustomer(
  db: Database,
  orderId: string,
  identity: CartIdentity,
) {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) {
    throw new ShippingError('NOT_FOUND', 404, 'Order not found');
  }

  const ownsByCustomer = Boolean(identity.customerId && order.customerId === identity.customerId);
  const ownsByGuest = Boolean(
    !identity.customerId &&
      identity.guestTokenHash &&
      order.guestTokenHash === identity.guestTokenHash,
  );
  if (!ownsByCustomer && !ownsByGuest) {
    throw new ShippingError('FORBIDDEN', 403, 'You do not have access to this order tracking');
  }

  const suborders = await db
    .select({
      suborder: merchantOrders,
      merchantName: merchants.name,
    })
    .from(merchantOrders)
    .innerJoin(merchants, eq(merchantOrders.merchantId, merchants.id))
    .where(eq(merchantOrders.orderId, order.id));

  const suborderIds = suborders.map((s) => s.suborder.id);
  const shipmentRows =
    suborderIds.length > 0
      ? await db
          .select()
          .from(shipments)
          .where(inArray(shipments.merchantOrderId, suborderIds))
      : [];

  const shipmentIds = shipmentRows.map((s) => s.id);
  const events =
    shipmentIds.length > 0
      ? await db
          .select()
          .from(shipmentEvents)
          .where(inArray(shipmentEvents.shipmentId, shipmentIds))
          .orderBy(asc(shipmentEvents.eventTimestamp))
      : [];

  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    merchantShipments: suborders.map((row) => {
      const shipment = shipmentRows.find((s) => s.merchantOrderId === row.suborder.id) ?? null;
      return {
        merchantOrderId: row.suborder.id,
        merchantOrderNumber: row.suborder.merchantOrderNumber,
        merchantName: row.merchantName,
        shipment: shipment
          ? {
              id: shipment.id,
              status: shipment.status,
              courierName: shipment.courierName,
              awbCode: shipment.awbCode,
              trackingUrl: shipment.trackingUrl,
              estimatedDeliveryAt: shipment.estimatedDeliveryAt,
              events: events.filter((e) => e.shipmentId === shipment.id),
            }
          : null,
      };
    }),
  };
}
