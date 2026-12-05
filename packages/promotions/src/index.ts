import {
  type Coupon,
  type Database,
  and,
  count,
  desc,
  eq,
  ne,
  sql,
  couponRedemptions,
  coupons,
  orders,
} from '@ecommerce/db';

export class PromotionError extends Error {
  constructor(
    public readonly code: 'VALIDATION_ERROR' | 'NOT_FOUND' | 'CONFLICT' | 'FORBIDDEN',
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'PromotionError';
  }
}

type DbOrTx = Pick<Database, 'select' | 'insert' | 'update' | 'delete'>;

export interface CreateCouponInput {
  code: string;
  fundingOwner: 'platform' | 'merchant';
  merchantId?: string | null;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minCartPaise?: number;
  maxDiscountPaise?: number | null;
  startsAt: Date;
  expiresAt: Date;
  maxTotalRedemptions?: number | null;
  maxPerCustomerRedemptions?: number;
  firstOrderOnly?: boolean;
  eligibleProductIds?: string[] | null;
  status?: 'active' | 'inactive' | 'expired';
}

export async function createCoupon(db: Database, input: CreateCouponInput): Promise<Coupon> {
  const code = input.code.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,32}$/.test(code)) {
    throw new PromotionError('VALIDATION_ERROR', 400, 'Coupon code must be 3-32 alphanumeric/dash/underscore characters');
  }
  if (input.fundingOwner === 'merchant' && !input.merchantId) {
    throw new PromotionError('VALIDATION_ERROR', 400, 'Merchant-funded coupon requires merchantId');
  }
  if (input.discountType === 'percentage' && (input.discountValue <= 0 || input.discountValue > 10000)) {
    throw new PromotionError('VALIDATION_ERROR', 400, 'Percentage discount must be 1-10000 bps');
  }
  if (input.discountType === 'fixed' && input.discountValue <= 0) {
    throw new PromotionError('VALIDATION_ERROR', 400, 'Fixed discount must be positive paise');
  }
  if (input.expiresAt <= input.startsAt) {
    throw new PromotionError('VALIDATION_ERROR', 400, 'Expiry must be after start time');
  }

  const [existing] = await db.select({ id: coupons.id }).from(coupons).where(eq(coupons.code, code)).limit(1);
  if (existing) {
    throw new PromotionError('CONFLICT', 409, `Coupon code "${code}" already exists`);
  }

  const [created] = await db
    .insert(coupons)
    .values({
      code,
      fundingOwner: input.fundingOwner,
      merchantId: input.fundingOwner === 'merchant' ? input.merchantId! : null,
      discountType: input.discountType,
      discountValue: input.discountValue,
      minCartPaise: input.minCartPaise ?? 0,
      maxDiscountPaise: input.maxDiscountPaise ?? null,
      startsAt: input.startsAt,
      expiresAt: input.expiresAt,
      maxTotalRedemptions: input.maxTotalRedemptions ?? null,
      maxPerCustomerRedemptions: input.maxPerCustomerRedemptions ?? 1,
      firstOrderOnly: Boolean(input.firstOrderOnly),
      eligibleProductIds: input.eligibleProductIds ?? null,
      status: input.status ?? 'active',
    })
    .returning();

  if (!created) throw new Error('Failed to create coupon');
  return created;
}

export async function listCoupons(db: Database, merchantId?: string) {
  if (merchantId) {
    return db
      .select()
      .from(coupons)
      .where(eq(coupons.merchantId, merchantId))
      .orderBy(desc(coupons.createdAt));
  }
  return db.select().from(coupons).orderBy(desc(coupons.createdAt));
}

export interface MerchantCartGroupForPromo {
  merchantId: string;
  subtotalPaise: number;
  items: Array<{ productId: string; lineTotalPaise: number }>;
}

export interface AllocatedCouponResult {
  totalDiscountPaise: number;
  platformDiscountPaise: number;
  merchantDiscountPaise: number;
  merchantAllocations: Map<
    string,
    { platformDiscountPaise: number; merchantDiscountPaise: number; totalDiscountPaise: number }
  >;
  appliedRedemptions: Array<{
    couponId: string;
    code: string;
    fundingOwner: 'platform' | 'merchant';
    discountPaise: number;
  }>;
}

/**
 * Validates coupons against live cart groups and deterministically allocates
 * platform-funded vs merchant-funded discounts in integer paise.
 */
export async function validateAndAllocateCoupons(
  tx: DbOrTx,
  input: {
    codes: string[];
    customerId?: string | null;
    customerEmail: string;
    merchantGroups: MerchantCartGroupForPromo[];
  },
): Promise<AllocatedCouponResult> {
  const uniqueCodes = [...new Set(input.codes.map((c) => c.trim().toUpperCase()).filter(Boolean))];
  const merchantAllocations = new Map<
    string,
    { platformDiscountPaise: number; merchantDiscountPaise: number; totalDiscountPaise: number }
  >();
  for (const g of input.merchantGroups) {
    merchantAllocations.set(g.merchantId, {
      platformDiscountPaise: 0,
      merchantDiscountPaise: 0,
      totalDiscountPaise: 0,
    });
  }

  if (uniqueCodes.length === 0) {
    return {
      totalDiscountPaise: 0,
      platformDiscountPaise: 0,
      merchantDiscountPaise: 0,
      merchantAllocations,
      appliedRedemptions: [],
    };
  }

  const now = new Date();
  const appliedRedemptions: AllocatedCouponResult['appliedRedemptions'] = [];
  let totalPlatformDiscount = 0;
  let totalMerchantDiscount = 0;

  for (const code of uniqueCodes) {
    const [coupon] = await tx.select().from(coupons).where(eq(coupons.code, code)).limit(1);
    if (!coupon) {
      throw new PromotionError('NOT_FOUND', 404, `Coupon "${code}" not found`);
    }
    if (coupon.status !== 'active' || coupon.startsAt > now || coupon.expiresAt <= now) {
      throw new PromotionError('VALIDATION_ERROR', 400, `Coupon "${code}" is not active or has expired`);
    }
    if (
      coupon.maxTotalRedemptions !== null &&
      coupon.currentRedemptions >= coupon.maxTotalRedemptions
    ) {
      throw new PromotionError('CONFLICT', 409, `Coupon "${code}" redemption limit reached`);
    }

    // Per-customer redemption check (excluding released redemptions)
    const [custCountRow] = await tx
      .select({ total: count() })
      .from(couponRedemptions)
      .where(
        and(
          eq(couponRedemptions.couponId, coupon.id),
          input.customerId
            ? eq(couponRedemptions.customerId, input.customerId)
            : eq(couponRedemptions.customerEmail, input.customerEmail.toLowerCase()),
          ne(couponRedemptions.status, 'released'),
        ),
      );

    if (Number(custCountRow?.total ?? 0) >= coupon.maxPerCustomerRedemptions) {
      throw new PromotionError(
        'CONFLICT',
        409,
        `You have already reached the usage limit for coupon "${code}"`,
      );
    }

    if (coupon.firstOrderOnly) {
      const [priorOrder] = await tx
        .select({ id: orders.id })
        .from(orders)
        .where(
          and(
            input.customerId
              ? eq(orders.customerId, input.customerId)
              : eq(orders.customerEmail, input.customerEmail.toLowerCase()),
            ne(orders.status, 'cancelled'),
          ),
        )
        .limit(1);
      if (priorOrder) {
        throw new PromotionError(
          'VALIDATION_ERROR',
          400,
          `Coupon "${code}" is valid only on first orders`,
        );
      }
    }

    // Determine eligible groups & subtotals
    const eligibleGroups = input.merchantGroups
      .filter((g) => coupon.fundingOwner === 'platform' || g.merchantId === coupon.merchantId)
      .map((g) => {
        const eligibleSubtotal = g.items
          .filter(
            (i) =>
              !coupon.eligibleProductIds ||
              coupon.eligibleProductIds.length === 0 ||
              coupon.eligibleProductIds.includes(i.productId),
          )
          .reduce((sum, i) => sum + i.lineTotalPaise, 0);
        return { merchantId: g.merchantId, eligibleSubtotal };
      })
      .filter((g) => g.eligibleSubtotal > 0);

    const totalEligiblePaise = eligibleGroups.reduce((s, g) => s + g.eligibleSubtotal, 0);
    if (totalEligiblePaise <= 0) {
      throw new PromotionError('VALIDATION_ERROR', 400, `Coupon "${code}" does not apply to items in cart`);
    }
    if (totalEligiblePaise < coupon.minCartPaise) {
      throw new PromotionError(
        'VALIDATION_ERROR',
        400,
        `Coupon "${code}" requires minimum eligible amount of ₹${(coupon.minCartPaise / 100).toFixed(2)}`,
      );
    }

    let rawDiscount =
      coupon.discountType === 'percentage'
        ? Math.floor((totalEligiblePaise * coupon.discountValue + 5000) / 10000)
        : coupon.discountValue;

    if (coupon.maxDiscountPaise !== null) {
      rawDiscount = Math.min(rawDiscount, coupon.maxDiscountPaise);
    }

    // Ensure discount never makes remaining order negative
    const remainingCapacity = eligibleGroups.reduce((sum, g) => {
      const alloc = merchantAllocations.get(g.merchantId)!;
      return sum + Math.max(0, g.eligibleSubtotal - alloc.totalDiscountPaise);
    }, 0);

    const finalDiscount = Math.min(rawDiscount, remainingCapacity);
    if (finalDiscount <= 0) continue;

    // Allocate deterministically across eligible merchants
    let remainingToAllocate = finalDiscount;
    for (let idx = 0; idx < eligibleGroups.length; idx++) {
      const eg = eligibleGroups[idx]!;
      const alloc = merchantAllocations.get(eg.merchantId)!;
      const room = Math.max(0, eg.eligibleSubtotal - alloc.totalDiscountPaise);

      let share =
        idx === eligibleGroups.length - 1
          ? remainingToAllocate
          : Math.floor((finalDiscount * eg.eligibleSubtotal) / totalEligiblePaise);
      share = Math.min(share, room, remainingToAllocate);

      if (coupon.fundingOwner === 'platform') {
        alloc.platformDiscountPaise += share;
        totalPlatformDiscount += share;
      } else {
        alloc.merchantDiscountPaise += share;
        totalMerchantDiscount += share;
      }
      alloc.totalDiscountPaise += share;
      remainingToAllocate -= share;
    }

    appliedRedemptions.push({
      couponId: coupon.id,
      code: coupon.code,
      fundingOwner: coupon.fundingOwner,
      discountPaise: finalDiscount,
    });
  }

  return {
    totalDiscountPaise: totalPlatformDiscount + totalMerchantDiscount,
    platformDiscountPaise: totalPlatformDiscount,
    merchantDiscountPaise: totalMerchantDiscount,
    merchantAllocations,
    appliedRedemptions,
  };
}

/**
 * Atomically reserves coupon redemptions inside checkout transaction.
 */
export async function reserveCouponRedemptionsTx(
  tx: DbOrTx,
  input: {
    orderId: string;
    customerId?: string | null;
    customerEmail: string;
    redemptions: AllocatedCouponResult['appliedRedemptions'];
  },
): Promise<void> {
  for (const r of input.redemptions) {
    const updated = await tx
      .update(coupons)
      .set({
        currentRedemptions: sql`${coupons.currentRedemptions} + 1`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(coupons.id, r.couponId),
          sql`(${coupons.maxTotalRedemptions} IS NULL OR ${coupons.currentRedemptions} < ${coupons.maxTotalRedemptions})`,
        ),
      )
      .returning({ id: coupons.id });

    if (updated.length === 0) {
      throw new PromotionError('CONFLICT', 409, `Coupon "${r.code}" redemption limit exceeded`);
    }

    await tx.insert(couponRedemptions).values({
      couponId: r.couponId,
      orderId: input.orderId,
      customerId: input.customerId ?? null,
      customerEmail: input.customerEmail.toLowerCase(),
      discountPaise: r.discountPaise,
      fundingOwner: r.fundingOwner,
      status: 'reserved',
    });
  }
}

export async function consumeCouponRedemptionsTx(tx: DbOrTx, orderId: string): Promise<void> {
  await tx
    .update(couponRedemptions)
    .set({ status: 'consumed', updatedAt: new Date() })
    .where(and(eq(couponRedemptions.orderId, orderId), eq(couponRedemptions.status, 'reserved')));
}

export async function releaseCouponRedemptionsTx(tx: DbOrTx, orderId: string): Promise<void> {
  const reserved = await tx
    .select()
    .from(couponRedemptions)
    .where(and(eq(couponRedemptions.orderId, orderId), eq(couponRedemptions.status, 'reserved')));

  for (const r of reserved) {
    await tx
      .update(coupons)
      .set({
        currentRedemptions: sql`GREATEST(0, ${coupons.currentRedemptions} - 1)`,
        updatedAt: new Date(),
      })
      .where(eq(coupons.id, r.couponId));

    await tx
      .update(couponRedemptions)
      .set({ status: 'released', updatedAt: new Date() })
      .where(eq(couponRedemptions.id, r.id));
  }
}
