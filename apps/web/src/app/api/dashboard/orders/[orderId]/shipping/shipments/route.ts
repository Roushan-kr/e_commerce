import { handleApiError, requireApiMerchant } from '@/lib/auth';
import { eq, getDb, merchantOrders, orders } from '@ecommerce/db';
import { dispatchNotification } from '@ecommerce/notifications';
import { createSuborderShipment } from '@ecommerce/shipping';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const createShipmentSchema = z.object({
  pickupAddressId: z.string().uuid(),
  quoteId: z.string().uuid().optional(),
  courierCode: z.string().optional(),
  lengthCm: z.coerce.number().int().min(1).max(500).default(20),
  breadthCm: z.coerce.number().int().min(1).max(500).default(15),
  heightCm: z.coerce.number().int().min(1).max(500).default(10),
  weightGrams: z.coerce.number().int().min(1).max(50000).default(500),
  isCod: z.boolean().optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orderId: string }> },
) {
  try {
    const { membership } = await requireApiMerchant();
    const { orderId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = createShipmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid shipment payload' },
        { status: 400 },
      );
    }

    const db = getDb();
    const shipment = await createSuborderShipment(db, {
      merchantId: membership.merchantId,
      merchantOrderId: orderId,
      ...parsed.data,
    });

    const [parentRow] = await db
      .select({ customerId: orders.customerId, customerEmail: orders.customerEmail, orderNumber: orders.orderNumber })
      .from(merchantOrders)
      .innerJoin(orders, eq(merchantOrders.orderId, orders.id))
      .where(eq(merchantOrders.id, orderId))
      .limit(1);

    if (parentRow?.customerId) {
      await dispatchNotification(db, {
        userId: parentRow.customerId,
        audience: 'customer',
        eventType: 'SHIPMENT_CREATED',
        idempotencyKey: `shipment_created:${shipment.id}`,
        title: `Shipment created for ${parentRow.orderNumber}`,
        body: `${membership.merchantName} has created a shipment for your order.`,
        recipientEmail: parentRow.customerEmail,
        metadata: { shipmentId: shipment.id },
      }).catch(() => undefined);
    }

    return NextResponse.json({ shipment }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
