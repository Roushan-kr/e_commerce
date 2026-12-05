import {
  type Database,
  type ShippingProviderName,
  codCollections,
  eq,
} from '@ecommerce/db';
import { ShippingError } from './types';

type DbOrTx = Pick<Database, 'select' | 'insert' | 'update' | 'delete'>;

export async function createCodCollectionForShipment(
  tx: DbOrTx,
  input: {
    shipmentId: string;
    merchantOrderId: string;
    expectedCodPaise: number;
    provider: ShippingProviderName;
  },
) {
  const [created] = await tx
    .insert(codCollections)
    .values({
      shipmentId: input.shipmentId,
      merchantOrderId: input.merchantOrderId,
      expectedCodPaise: input.expectedCodPaise,
      collectedCodPaise: 0,
      remittedCodPaise: 0,
      provider: input.provider,
      collectionStatus: 'pending',
    })
    .onConflictDoNothing({ target: codCollections.shipmentId })
    .returning();

  return created;
}

/**
 * Records COD collected by courier. Never marks COD as collected merely on delivery;
 * requires explicit collection amount and provider reference.
 */
export async function recordCodCollection(
  db: Database,
  input: {
    shipmentId: string;
    collectedCodPaise: number;
    providerReference: string;
  },
) {
  if (!Number.isSafeInteger(input.collectedCodPaise) || input.collectedCodPaise < 0) {
    throw new ShippingError('VALIDATION_ERROR', 400, 'Collected COD must be non-negative integer paise');
  }

  const [record] = await db
    .select()
    .from(codCollections)
    .where(eq(codCollections.shipmentId, input.shipmentId))
    .limit(1);

  if (!record) {
    throw new ShippingError('NOT_FOUND', 404, 'COD collection record not found');
  }

  const nextStatus =
    input.collectedCodPaise < record.expectedCodPaise ? 'discrepancy' : 'collected';

  const [updated] = await db
    .update(codCollections)
    .set({
      collectedCodPaise: input.collectedCodPaise,
      providerReference: input.providerReference,
      collectionStatus: nextStatus,
      updatedAt: new Date(),
    })
    .where(eq(codCollections.id, record.id))
    .returning();

  return updated ?? record;
}

/**
 * Records COD remittance from shipping provider idempotently by providerReference.
 */
export async function recordCodRemittance(
  db: Database,
  input: {
    shipmentId: string;
    remittedAmountPaise: number;
    providerReference: string;
  },
) {
  if (!Number.isSafeInteger(input.remittedAmountPaise) || input.remittedAmountPaise <= 0) {
    throw new ShippingError('VALIDATION_ERROR', 400, 'Remitted COD must be positive integer paise');
  }

  const [record] = await db
    .select()
    .from(codCollections)
    .where(eq(codCollections.shipmentId, input.shipmentId))
    .limit(1);

  if (!record) {
    throw new ShippingError('NOT_FOUND', 404, 'COD collection record not found');
  }

  // Idempotent if same remittance reference already recorded
  if (record.providerReference === input.providerReference && record.remittedCodPaise > 0) {
    return record;
  }

  const totalRemitted = record.remittedCodPaise + input.remittedAmountPaise;
  const nextStatus =
    totalRemitted === record.expectedCodPaise
      ? 'remitted'
      : totalRemitted < record.expectedCodPaise
        ? 'partially_remitted'
        : 'discrepancy';

  const [updated] = await db
    .update(codCollections)
    .set({
      remittedCodPaise: totalRemitted,
      providerReference: input.providerReference,
      collectionStatus: nextStatus,
      remittedAt: nextStatus === 'remitted' ? new Date() : record.remittedAt,
      updatedAt: new Date(),
    })
    .where(eq(codCollections.id, record.id))
    .returning();

  return updated ?? record;
}

export async function reconcileCodCollection(db: Database, shipmentId: string) {
  const [record] = await db
    .select()
    .from(codCollections)
    .where(eq(codCollections.shipmentId, shipmentId))
    .limit(1);

  if (!record) {
    throw new ShippingError('NOT_FOUND', 404, 'COD collection record not found');
  }

  const outstandingPaise = record.expectedCodPaise - record.remittedCodPaise;
  const hasDiscrepancy =
    record.collectionStatus === 'discrepancy' ||
    (record.collectedCodPaise > 0 && record.collectedCodPaise !== record.expectedCodPaise) ||
    record.remittedCodPaise > record.expectedCodPaise;

  return {
    shipmentId: record.shipmentId,
    expectedCodPaise: record.expectedCodPaise,
    collectedCodPaise: record.collectedCodPaise,
    remittedCodPaise: record.remittedCodPaise,
    outstandingPaise,
    collectionStatus: record.collectionStatus,
    hasDiscrepancy,
  };
}
