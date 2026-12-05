import {
  type Database,
  and,
  codCollections,
  eq,
  lt,
  ndrRecords,
  shipments,
  shippingRateQuotes,
  shippingWebhookEvents,
} from '@ecommerce/db';

/**
 * Deletes expired shipping rate quotes. Safe and idempotent to run repeatedly.
 */
export async function expireStaleShippingQuotes(db: Database): Promise<number> {
  const deleted = await db
    .delete(shippingRateQuotes)
    .where(lt(shippingRateQuotes.expiresAt, new Date()))
    .returning({ id: shippingRateQuotes.id });
  return deleted.length;
}

/**
 * Detects shipments stuck in non-terminal pre-delivery states past thresholdHours.
 */
export async function detectStaleShipments(db: Database, thresholdHours = 72) {
  const cutoff = new Date(Date.now() - thresholdHours * 60 * 60 * 1000);
  return db
    .select({ id: shipments.id, status: shipments.status, merchantId: shipments.merchantId })
    .from(shipments)
    .where(and(eq(shipments.status, 'in_transit'), lt(shipments.updatedAt, cutoff)));
}

/**
 * Returns open NDR records requiring merchant/platform review.
 */
export async function listOpenNdrReminders(db: Database) {
  return db.select().from(ndrRecords).where(eq(ndrRecords.status, 'open'));
}

/**
 * Returns failed shipping webhooks eligible for retry.
 */
export async function listRetryableShippingWebhooks(db: Database, maxAttempts = 5) {
  return db
    .select()
    .from(shippingWebhookEvents)
    .where(
      and(
        eq(shippingWebhookEvents.processingStatus, 'failed'),
        lt(shippingWebhookEvents.processingAttempts, maxAttempts),
      ),
    );
}

/**
 * Returns COD collections not yet fully remitted.
 */
export async function listPendingCodReconciliations(db: Database) {
  return db
    .select()
    .from(codCollections)
    .where(eq(codCollections.collectionStatus, 'pending'));
}
