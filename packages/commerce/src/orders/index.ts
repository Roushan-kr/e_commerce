import {
  type Database,
  type MerchantOrder,
  type MerchantOrderStatus,
  type Order,
  type OrderItem,
  and,
  desc,
  eq,
  inArray,
  merchantOrders,
  merchants,
  orderItems,
  orders,
} from '@ecommerce/db';
import { type CartIdentity } from '../cart';
import { CommerceError } from '../errors';
import { commitOrderReservations, releaseOrderReservations } from '../inventory';

export const ALLOWED_MERCHANT_ORDER_TRANSITIONS: Record<
  MerchantOrderStatus,
  MerchantOrderStatus[]
> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export interface CustomerOrderDetail {
  order: Order;
  merchantOrders: Array<{
    suborder: MerchantOrder;
    merchantName: string;
    merchantSlug: string;
    items: OrderItem[];
  }>;
}

function assertOrderOwnership(order: Order, identity: CartIdentity): void {
  const ownsByCustomer = Boolean(identity.customerId && order.customerId === identity.customerId);
  const ownsByGuest = Boolean(
    !identity.customerId &&
      identity.guestTokenHash &&
      order.guestTokenHash === identity.guestTokenHash,
  );
  if (!ownsByCustomer && !ownsByGuest) {
    throw new CommerceError('FORBIDDEN', 403, 'You do not have access to this order');
  }
}

export async function getCustomerOrders(
  db: Database,
  identity: CartIdentity,
): Promise<Order[]> {
  if (identity.customerId) {
    return db
      .select()
      .from(orders)
      .where(eq(orders.customerId, identity.customerId))
      .orderBy(desc(orders.createdAt));
  }
  if (identity.guestTokenHash) {
    return db
      .select()
      .from(orders)
      .where(eq(orders.guestTokenHash, identity.guestTokenHash))
      .orderBy(desc(orders.createdAt));
  }
  return [];
}

export async function getCustomerOrderById(
  db: Database,
  orderId: string,
  identity: CartIdentity,
): Promise<CustomerOrderDetail> {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) {
    throw new CommerceError('NOT_FOUND', 404, 'Order not found');
  }

  assertOrderOwnership(order, identity);

  const suborderRows = await db
    .select({
      suborder: merchantOrders,
      merchantName: merchants.name,
      merchantSlug: merchants.slug,
    })
    .from(merchantOrders)
    .innerJoin(merchants, eq(merchantOrders.merchantId, merchants.id))
    .where(eq(merchantOrders.orderId, order.id));

  const suborderIds = suborderRows.map((r) => r.suborder.id);
  const items =
    suborderIds.length > 0
      ? await db
          .select()
          .from(orderItems)
          .where(inArray(orderItems.merchantOrderId, suborderIds))
      : [];

  return {
    order,
    merchantOrders: suborderRows.map((row) => ({
      suborder: row.suborder,
      merchantName: row.merchantName,
      merchantSlug: row.merchantSlug,
      items: items.filter((i) => i.merchantOrderId === row.suborder.id),
    })),
  };
}

/**
 * Simulates a mock payment event (paid/failed) idempotently inside a DB transaction.
 * Rejects payment completion if the inventory reservation has already expired.
 */
export async function simulateMockPayment(
  db: Database,
  orderId: string,
  outcome: 'paid' | 'failed',
  identity?: CartIdentity,
): Promise<Order> {
  const result = await db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!order) {
      throw new CommerceError('NOT_FOUND', 404, 'Order not found');
    }

    if (identity) {
      assertOrderOwnership(order, identity);
    }

    // Idempotent: ignore duplicate payment events if already settled/failed
    if (order.paymentStatus !== 'pending') {
      return { expired: false as const, order };
    }

    if (outcome === 'paid' && order.reservationExpiresAt.getTime() <= Date.now()) {
      await releaseOrderReservations(tx, order.id, 'expired');
      const [cancelled] = await tx
        .update(orders)
        .set({ status: 'cancelled', paymentStatus: 'failed', updatedAt: new Date() })
        .where(eq(orders.id, order.id))
        .returning();
      await tx
        .update(merchantOrders)
        .set({ status: 'cancelled', updatedAt: new Date() })
        .where(eq(merchantOrders.orderId, order.id));

      return { expired: true as const, order: cancelled ?? order };
    }

    if (outcome === 'paid') {
      await commitOrderReservations(tx, order.id);
      const [updated] = await tx
        .update(orders)
        .set({ status: 'confirmed', paymentStatus: 'paid', updatedAt: new Date() })
        .where(eq(orders.id, order.id))
        .returning();
      await tx
        .update(merchantOrders)
        .set({ status: 'confirmed', updatedAt: new Date() })
        .where(eq(merchantOrders.orderId, order.id));
      return { expired: false as const, order: updated ?? order };
    }

    await releaseOrderReservations(tx, order.id, 'released');
    const [cancelled] = await tx
      .update(orders)
      .set({ status: 'cancelled', paymentStatus: 'failed', updatedAt: new Date() })
      .where(eq(orders.id, order.id))
      .returning();
    await tx
      .update(merchantOrders)
      .set({ status: 'cancelled', updatedAt: new Date() })
      .where(eq(merchantOrders.orderId, order.id));
    return { expired: false as const, order: cancelled ?? order };
  });

  if (result.expired) {
    throw new CommerceError(
      'EXPIRED_RESERVATION',
      409,
      'Inventory reservation expired before payment could complete',
    );
  }

  return result.order;
}

export async function getMerchantSuborders(db: Database, merchantId: string) {
  return db
    .select({
      suborder: merchantOrders,
      orderNumber: orders.orderNumber,
      customerName: orders.customerName,
      customerEmail: orders.customerEmail,
      paymentStatus: orders.paymentStatus,
    })
    .from(merchantOrders)
    .innerJoin(orders, eq(merchantOrders.orderId, orders.id))
    .where(eq(merchantOrders.merchantId, merchantId))
    .orderBy(desc(merchantOrders.createdAt));
}

export async function getMerchantSuborderById(
  db: Database,
  merchantId: string,
  merchantOrderId: string,
) {
  const [row] = await db
    .select({
      suborder: merchantOrders,
      order: orders,
    })
    .from(merchantOrders)
    .innerJoin(orders, eq(merchantOrders.orderId, orders.id))
    .where(
      and(eq(merchantOrders.id, merchantOrderId), eq(merchantOrders.merchantId, merchantId)),
    )
    .limit(1);

  if (!row) {
    throw new CommerceError('NOT_FOUND', 404, 'Merchant order not found');
  }

  const items = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.merchantOrderId, row.suborder.id));

  return {
    suborder: row.suborder,
    order: row.order,
    items,
  };
}

export async function transitionMerchantSuborderStatus(
  db: Database,
  merchantId: string,
  merchantOrderId: string,
  nextStatus: MerchantOrderStatus,
): Promise<MerchantOrder> {
  return db.transaction(async (tx) => {
    const [suborder] = await tx
      .select()
      .from(merchantOrders)
      .where(
        and(eq(merchantOrders.id, merchantOrderId), eq(merchantOrders.merchantId, merchantId)),
      )
      .limit(1);

    if (!suborder) {
      throw new CommerceError('NOT_FOUND', 404, 'Merchant order not found');
    }

    if (suborder.status === nextStatus) {
      return suborder;
    }

    const allowed = ALLOWED_MERCHANT_ORDER_TRANSITIONS[suborder.status] ?? [];
    if (!allowed.includes(nextStatus)) {
      throw new CommerceError(
        'INVALID_STATUS_TRANSITION',
        409,
        `Cannot transition merchant order from "${suborder.status}" to "${nextStatus}"`,
      );
    }

    const [updated] = await tx
      .update(merchantOrders)
      .set({ status: nextStatus, updatedAt: new Date() })
      .where(
        and(eq(merchantOrders.id, merchantOrderId), eq(merchantOrders.merchantId, merchantId)),
      )
      .returning();

    const siblings = await tx
      .select({ status: merchantOrders.status })
      .from(merchantOrders)
      .where(eq(merchantOrders.orderId, suborder.orderId));

    const allCompleted = siblings.every((s) => s.status === 'completed');
    const allCancelled = siblings.every((s) => s.status === 'cancelled');
    const anyCancelled = siblings.some((s) => s.status === 'cancelled');

    if (allCompleted) {
      await tx
        .update(orders)
        .set({ status: 'completed', updatedAt: new Date() })
        .where(eq(orders.id, suborder.orderId));
    } else if (allCancelled) {
      await tx
        .update(orders)
        .set({ status: 'cancelled', updatedAt: new Date() })
        .where(eq(orders.id, suborder.orderId));
    } else if (anyCancelled) {
      await tx
        .update(orders)
        .set({ status: 'partially_cancelled', updatedAt: new Date() })
        .where(eq(orders.id, suborder.orderId));
    }

    return updated ?? suborder;
  });
}
