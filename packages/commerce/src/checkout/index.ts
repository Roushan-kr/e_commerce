import { randomBytes } from 'node:crypto';
import {
  type AddressSnapshot,
  type Database,
  cartItems,
  carts,
  desc,
  eq,
  merchantOrders,
  merchants,
  orderItems,
  orders,
  products,
} from '@ecommerce/db';
import { type CartIdentity } from '../cart';
import { calculateCommissionPaise } from '../commission';
import { CommerceError } from '../errors';
import { DEFAULT_RESERVATION_MINUTES, reserveInventoryForOrder } from '../inventory';
import {
  PromotionError,
  reserveCouponRedemptionsTx,
  validateAndAllocateCoupons,
} from '@ecommerce/promotions';

export interface CheckoutInput {
  identity: CartIdentity;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: AddressSnapshot;
  billingAddress?: AddressSnapshot;
  idempotencyKey?: string;
  reservationMinutes?: number;
  couponCodes?: string[];
}

export interface CheckoutResult {
  orderId: string;
  orderNumber: string;
  subtotalPaise: number;
  discountPaise: number;
  platformDiscountPaise: number;
  merchantDiscountPaise: number;
  totalPaise: number;
  status: string;
  paymentStatus: string;
  merchantOrderCount: number;
}

function generateOrderNumber(prefix: string): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${randPart}`;
}

/**
 * Executes a transactional multi-merchant checkout:
 * revalidates prices/stock/merchant approval, reserves inventory atomically,
 * creates one parent order + one merchant suborder per merchant + immutable order items,
 * and clears the cart.
 */
export async function submitCheckout(
  db: Database,
  input: CheckoutInput,
): Promise<CheckoutResult> {
  if (input.idempotencyKey) {
    const [existing] = await db
      .select()
      .from(orders)
      .where(eq(orders.idempotencyKey, input.idempotencyKey))
      .limit(1);

    if (existing) {
      const suborders = await db
        .select({ id: merchantOrders.id })
        .from(merchantOrders)
        .where(eq(merchantOrders.orderId, existing.id));

      return {
        orderId: existing.id,
        orderNumber: existing.orderNumber,
        subtotalPaise: existing.subtotalPaise,
        discountPaise: existing.discountPaise,
        platformDiscountPaise: existing.platformDiscountPaise,
        merchantDiscountPaise: existing.merchantDiscountPaise,
        totalPaise: existing.totalPaise,
        status: existing.status,
        paymentStatus: existing.paymentStatus,
        merchantOrderCount: suborders.length,
      };
    }
  }

  return db.transaction(async (tx) => {
    const cartRow = input.identity.customerId
      ? (
          await tx
            .select()
            .from(carts)
            .where(eq(carts.customerId, input.identity.customerId))
            .orderBy(desc(carts.updatedAt))
            .limit(1)
        )[0]
      : input.identity.guestTokenHash
        ? (
            await tx
              .select()
              .from(carts)
              .where(eq(carts.guestTokenHash, input.identity.guestTokenHash))
              .limit(1)
          )[0]
        : undefined;

    if (!cartRow) {
      throw new CommerceError('VALIDATION_ERROR', 400, 'Cart is empty');
    }

    const rows = await tx
      .select({
        item: cartItems,
        product: products,
        merchant: merchants,
      })
      .from(cartItems)
      .innerJoin(products, eq(cartItems.productId, products.id))
      .innerJoin(merchants, eq(products.merchantId, merchants.id))
      .where(eq(cartItems.cartId, cartRow.id));

    if (rows.length === 0) {
      throw new CommerceError('VALIDATION_ERROR', 400, 'Cart is empty');
    }

    // Group items by merchant and revalidate live DB prices/status
    const groups = new Map<
      string,
      {
        merchant: (typeof rows)[0]['merchant'];
        subtotalPaise: number;
        items: Array<{
          product: (typeof rows)[0]['product'];
          quantity: number;
          lineTotalPaise: number;
        }>;
      }
    >();

    let parentSubtotalPaise = 0;

    for (const row of rows) {
      if (row.merchant.status !== 'APPROVED') {
        throw new CommerceError(
          'FORBIDDEN',
          400,
          `Merchant "${row.merchant.name}" is not approved to accept orders`,
        );
      }
      if (row.product.status !== 'active') {
        throw new CommerceError(
          'VALIDATION_ERROR',
          400,
          `Product "${row.product.title}" is no longer available`,
        );
      }
      if (row.item.quantity <= 0) {
        throw new CommerceError('VALIDATION_ERROR', 400, 'Invalid item quantity in cart');
      }

      const lineTotalPaise = row.product.pricePaise * row.item.quantity;
      parentSubtotalPaise += lineTotalPaise;

      const existingGroup = groups.get(row.merchant.id);
      if (existingGroup) {
        existingGroup.subtotalPaise += lineTotalPaise;
        existingGroup.items.push({
          product: row.product,
          quantity: row.item.quantity,
          lineTotalPaise,
        });
      } else {
        groups.set(row.merchant.id, {
          merchant: row.merchant,
          subtotalPaise: lineTotalPaise,
          items: [
            {
              product: row.product,
              quantity: row.item.quantity,
              lineTotalPaise,
            },
          ],
        });
      }
    }

    const promo = await validateAndAllocateCoupons(tx, {
      codes: input.couponCodes ?? [],
      customerId: input.identity.customerId,
      customerEmail: input.customerEmail,
      merchantGroups: Array.from(groups.entries()).map(([merchantId, g]) => ({
        merchantId,
        subtotalPaise: g.subtotalPaise,
        items: g.items.map((i) => ({
          productId: i.product.id,
          lineTotalPaise: i.lineTotalPaise,
        })),
      })),
    }).catch((err) => {
      if (err instanceof PromotionError) {
        throw new CommerceError('VALIDATION_ERROR', err.statusCode, err.message);
      }
      throw err;
    });

    const finalTotalPaise = Math.max(0, parentSubtotalPaise - promo.totalDiscountPaise);
    const reservationMinutes = input.reservationMinutes ?? DEFAULT_RESERVATION_MINUTES;
    const reservationExpiresAt = new Date(Date.now() + reservationMinutes * 60 * 1000);
    const orderNumber = generateOrderNumber('ORD');

    const [createdOrder] = await tx
      .insert(orders)
      .values({
        orderNumber,
        customerId: input.identity.customerId ?? null,
        guestTokenHash: input.identity.customerId ? null : (input.identity.guestTokenHash ?? null),
        idempotencyKey: input.idempotencyKey ?? null,
        cartId: cartRow.id,
        subtotalPaise: parentSubtotalPaise,
        discountPaise: promo.totalDiscountPaise,
        platformDiscountPaise: promo.platformDiscountPaise,
        merchantDiscountPaise: promo.merchantDiscountPaise,
        shippingPaise: 0,
        taxPaise: 0,
        totalPaise: finalTotalPaise,
        currency: 'INR',
        status: 'pending_payment',
        paymentStatus: 'pending',
        customerName: input.customerName,
        customerEmail: input.customerEmail,
        customerPhone: input.customerPhone,
        shippingAddress: input.shippingAddress,
        billingAddress: input.billingAddress ?? input.shippingAddress,
        reservationExpiresAt,
      })
      .returning();

    if (!createdOrder) {
      throw new Error('Failed to create parent order');
    }

    if (promo.appliedRedemptions.length > 0) {
      await reserveCouponRedemptionsTx(tx, {
        orderId: createdOrder.id,
        customerId: input.identity.customerId,
        customerEmail: input.customerEmail,
        redemptions: promo.appliedRedemptions,
      });
    }

    await reserveInventoryForOrder(tx, {
      orderId: createdOrder.id,
      expiresAt: reservationExpiresAt,
      items: rows.map((r) => ({
        productId: r.product.id,
        merchantId: r.merchant.id,
        quantity: r.item.quantity,
      })),
    });

    let suborderIndex = 1;
    for (const [merchantId, group] of groups.entries()) {
      const promoAlloc = promo.merchantAllocations.get(merchantId) ?? {
        platformDiscountPaise: 0,
        merchantDiscountPaise: 0,
        totalDiscountPaise: 0,
      };
      // Merchant-funded discount reduces commissionable subtotal; platform-funded discount does not reduce merchant earnings
      const commissionEligiblePaise = Math.max(
        0,
        group.subtotalPaise - promoAlloc.merchantDiscountPaise,
      );
      const commission = calculateCommissionPaise(
        commissionEligiblePaise,
        group.merchant.commissionBps,
      );
      const merchantOrderNumber = `${orderNumber}-M${suborderIndex}`;
      suborderIndex += 1;

      const [createdSuborder] = await tx
        .insert(merchantOrders)
        .values({
          orderId: createdOrder.id,
          merchantId,
          merchantOrderNumber,
          subtotalPaise: group.subtotalPaise,
          discountPaise: promoAlloc.totalDiscountPaise,
          platformDiscountPaise: promoAlloc.platformDiscountPaise,
          merchantDiscountPaise: promoAlloc.merchantDiscountPaise,
          shippingPaise: 0,
          taxPaise: 0,
          commissionRateBps: commission.commissionRateBps,
          commissionPaise: commission.commissionPaise,
          merchantAmountPaise: commission.merchantAmountPaise,
          status: 'pending',
        })
        .returning();

      if (!createdSuborder) {
        throw new Error('Failed to create merchant suborder');
      }

      await tx.insert(orderItems).values(
        group.items.map((item) => ({
          merchantOrderId: createdSuborder.id,
          productId: item.product.id,
          productName: item.product.title,
          productSku: item.product.sku,
          productSlug: item.product.slug,
          unitPricePaise: item.product.pricePaise,
          quantity: item.quantity,
          lineTotalPaise: item.lineTotalPaise,
          taxPaise: 0,
        })),
      );
    }

    await tx.delete(cartItems).where(eq(cartItems.cartId, cartRow.id));

    return {
      orderId: createdOrder.id,
      orderNumber: createdOrder.orderNumber,
      subtotalPaise: createdOrder.subtotalPaise,
      discountPaise: createdOrder.discountPaise,
      platformDiscountPaise: createdOrder.platformDiscountPaise,
      merchantDiscountPaise: createdOrder.merchantDiscountPaise,
      totalPaise: createdOrder.totalPaise,
      status: createdOrder.status,
      paymentStatus: createdOrder.paymentStatus,
      merchantOrderCount: groups.size,
    };
  });
}
