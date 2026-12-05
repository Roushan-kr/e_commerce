import { releaseCouponRedemptionsTx } from '@ecommerce/promotions';
import {
  type Database,
  and,
  eq,
  inventoryMovements,
  inventoryReservations,
  lt,
  orders,
  merchantOrders,
  products,
  sql,
} from '@ecommerce/db';
import { CommerceError } from '../errors';

export const DEFAULT_RESERVATION_MINUTES = 15;

export interface ReservationItemInput {
  productId: string;
  merchantId: string;
  quantity: number;
}

type DbOrTx = Pick<Database, 'select' | 'insert' | 'update' | 'delete'>;

/**
 * Atomically reserves inventory for an order inside an active DB transaction.
 * Uses conditional SQL update (stock_quantity - reserved_quantity >= qty) to prevent overselling.
 */
export async function reserveInventoryForOrder(
  tx: DbOrTx,
  input: {
    orderId: string;
    items: ReservationItemInput[];
    expiresAt: Date;
  },
): Promise<void> {
  // Deterministic order prevents deadlocks during concurrent checkouts
  const sorted = [...input.items].sort((a, b) => a.productId.localeCompare(b.productId));

  for (const item of sorted) {
    if (item.quantity <= 0) {
      throw new CommerceError('VALIDATION_ERROR', 400, 'Reservation quantity must be positive');
    }

    const updated = await tx
      .update(products)
      .set({
        reservedQuantity: sql`${products.reservedQuantity} + ${item.quantity}`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(products.id, item.productId),
          eq(products.status, 'active'),
          sql`(${products.stockQuantity} - ${products.reservedQuantity}) >= ${item.quantity}`,
        ),
      )
      .returning({ id: products.id });

    if (updated.length === 0) {
      throw new CommerceError(
        'INSUFFICIENT_STOCK',
        409,
        'One or more items no longer have sufficient stock',
      );
    }

    await tx.insert(inventoryReservations).values({
      orderId: input.orderId,
      productId: item.productId,
      merchantId: item.merchantId,
      quantity: item.quantity,
      status: 'active',
      expiresAt: input.expiresAt,
    });

    await tx.insert(inventoryMovements).values({
      productId: item.productId,
      merchantId: item.merchantId,
      quantityDelta: -item.quantity,
      movementType: 'reserve',
      referenceType: 'order',
      referenceId: input.orderId,
    });
  }
}

/**
 * Converts active reservations into sold inventory upon successful payment.
 */
export async function commitOrderReservations(tx: DbOrTx, orderId: string): Promise<void> {
  const activeReservations = await tx
    .select()
    .from(inventoryReservations)
    .where(
      and(
        eq(inventoryReservations.orderId, orderId),
        eq(inventoryReservations.status, 'active'),
      ),
    );

  for (const res of activeReservations) {
    const updated = await tx
      .update(products)
      .set({
        stockQuantity: sql`${products.stockQuantity} - ${res.quantity}`,
        reservedQuantity: sql`${products.reservedQuantity} - ${res.quantity}`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(products.id, res.productId),
          sql`${products.stockQuantity} >= ${res.quantity}`,
          sql`${products.reservedQuantity} >= ${res.quantity}`,
        ),
      )
      .returning({ id: products.id });

    if (updated.length === 0) {
      throw new CommerceError('CONFLICT', 409, 'Failed to commit inventory reservation');
    }

    await tx
      .update(inventoryReservations)
      .set({ status: 'committed', updatedAt: new Date() })
      .where(eq(inventoryReservations.id, res.id));

    await tx.insert(inventoryMovements).values({
      productId: res.productId,
      merchantId: res.merchantId,
      quantityDelta: 0,
      movementType: 'commit',
      referenceType: 'order',
      referenceId: orderId,
    });
  }
}

/**
 * Releases active reservations back to available stock on payment failure or expiry.
 */
export async function releaseOrderReservations(
  tx: DbOrTx,
  orderId: string,
  targetStatus: 'released' | 'expired',
): Promise<void> {
  const activeReservations = await tx
    .select()
    .from(inventoryReservations)
    .where(
      and(
        eq(inventoryReservations.orderId, orderId),
        eq(inventoryReservations.status, 'active'),
      ),
    );

  for (const res of activeReservations) {
    await tx
      .update(products)
      .set({
        reservedQuantity: sql`GREATEST(0, ${products.reservedQuantity} - ${res.quantity})`,
        updatedAt: new Date(),
      })
      .where(eq(products.id, res.productId));

    await tx
      .update(inventoryReservations)
      .set({ status: targetStatus, updatedAt: new Date() })
      .where(eq(inventoryReservations.id, res.id));

    await tx.insert(inventoryMovements).values({
      productId: res.productId,
      merchantId: res.merchantId,
      quantityDelta: res.quantity,
      movementType: 'release',
      referenceType: 'order',
      referenceId: orderId,
    });
  }

  await releaseCouponRedemptionsTx(tx, orderId);
}

/**
 * Releases all expired active reservations and cancels their pending orders.
 */
export async function expireStaleReservations(db: Database): Promise<number> {
  const now = new Date();
  const stale = await db
    .select({ orderId: inventoryReservations.orderId })
    .from(inventoryReservations)
    .where(
      and(
        eq(inventoryReservations.status, 'active'),
        lt(inventoryReservations.expiresAt, now),
      ),
    );

  const uniqueOrderIds = [...new Set(stale.map((r) => r.orderId))];
  for (const orderId of uniqueOrderIds) {
    await db.transaction(async (tx) => {
      await releaseOrderReservations(tx, orderId, 'expired');
      await tx
        .update(orders)
        .set({ status: 'cancelled', paymentStatus: 'failed', updatedAt: new Date() })
        .where(and(eq(orders.id, orderId), eq(orders.paymentStatus, 'pending')));
      await tx
        .update(merchantOrders)
        .set({ status: 'cancelled', updatedAt: new Date() })
        .where(and(eq(merchantOrders.orderId, orderId), eq(merchantOrders.status, 'pending')));
    });
  }

  return uniqueOrderIds.length;
}
