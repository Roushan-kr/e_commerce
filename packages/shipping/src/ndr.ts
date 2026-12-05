import {
  type Database,
  type NdrResolution,
  and,
  desc,
  eq,
  ndrRecords,
  shipments,
} from '@ecommerce/db';
import { recordShipmentTrackingEvent } from './tracking';
import { ShippingError } from './types';

export async function listShipmentNdrs(
  db: Database,
  merchantId: string,
  shipmentId: string,
) {
  const [shipment] = await db
    .select({ id: shipments.id })
    .from(shipments)
    .where(and(eq(shipments.id, shipmentId), eq(shipments.merchantId, merchantId)))
    .limit(1);

  if (!shipment) {
    throw new ShippingError('NOT_FOUND', 404, 'Shipment not found');
  }

  return db
    .select()
    .from(ndrRecords)
    .where(eq(ndrRecords.shipmentId, shipmentId))
    .orderBy(desc(ndrRecords.createdAt));
}

export async function resolveNdrRecord(
  db: Database,
  input: {
    merchantId: string;
    shipmentId: string;
    ndrId: string;
    resolution: NdrResolution;
    resolutionNotes?: string;
  },
) {
  const [shipment] = await db
    .select()
    .from(shipments)
    .where(and(eq(shipments.id, input.shipmentId), eq(shipments.merchantId, input.merchantId)))
    .limit(1);

  if (!shipment) {
    throw new ShippingError('NOT_FOUND', 404, 'Shipment not found');
  }

  const [ndr] = await db
    .select()
    .from(ndrRecords)
    .where(and(eq(ndrRecords.id, input.ndrId), eq(ndrRecords.shipmentId, input.shipmentId)))
    .limit(1);

  if (!ndr) {
    throw new ShippingError('NOT_FOUND', 404, 'NDR record not found');
  }

  const [updated] = await db
    .update(ndrRecords)
    .set({
      status: 'resolved',
      resolution: input.resolution,
      resolutionNotes: input.resolutionNotes ?? null,
      updatedAt: new Date(),
    })
    .where(eq(ndrRecords.id, ndr.id))
    .returning();

  if (input.resolution === 'return_to_origin') {
    await recordShipmentTrackingEvent(db, {
      shipmentId: shipment.id,
      providerEventId: `ndr_rto_${ndr.id}`,
      eventType: 'RTO_INITIATED',
      status: 'rto_initiated',
      description: `RTO initiated from NDR: ${input.resolutionNotes ?? ndr.reasonDescription}`,
    });
  } else if (input.resolution === 'reattempt_delivery') {
    await recordShipmentTrackingEvent(db, {
      shipmentId: shipment.id,
      providerEventId: `ndr_reattempt_${ndr.id}`,
      eventType: 'REATTEMPT_SCHEDULED',
      status: 'out_for_delivery',
      description: `Delivery reattempt scheduled: ${input.resolutionNotes ?? ''}`.trim(),
    });
  }

  return updated ?? ndr;
}
