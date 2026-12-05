import { randomBytes } from 'node:crypto';
import {
  type AddressSnapshot,
  type Database,
  cartItems,
  carts,
  desc,
  eq,
  inArray,
  merchantOrders,
  merchantTaxProfiles,
  merchants,
  orderItems,
  orders,
  products,
  taxClassifications,
} from '@ecommerce/db';
import {
  calculateSuborderTax,
  normalizeStateCode,
  type SuborderTaxResult,
} from '@ecommerce/tax';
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

    const merchantIds = Array.from(groups.keys());
    const taxProfileRows =
      merchantIds.length > 0
        ? await tx
            .select()
            .from(merchantTaxProfiles)
            .where(inArray(merchantTaxProfiles.merchantId, merchantIds))
        : [];
    const taxProfileByMerchant = new Map(taxProfileRows.map((p) => [p.merchantId, p]));

    const classificationIds = Array.from(
      new Set(
        rows
          .map((r) => r.product.taxClassificationId)
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const classificationRows =
      classificationIds.length > 0
        ? await tx
            .select()
            .from(taxClassifications)
            .where(inArray(taxClassifications.id, classificationIds))
        : [];
    const classificationById = new Map(classificationRows.map((c) => [c.id, c]));

    let customerStateCode = '29';
    try {
      customerStateCode = normalizeStateCode(input.shippingAddress.state);
    } catch (err) {
      if (classificationIds.length > 0) {
        throw new CommerceError(
          'VALIDATION_ERROR',
          400,
          err instanceof Error ? err.message : 'Invalid shipping state for GST calculation',
        );
      }
    }

    const suborderTaxByMerchant = new Map<
      string,
      { taxResult: SuborderTaxResult; maxRuleVersion: number }
    >();
    let parentTaxableAmountPaise = 0;
    let parentCgstPaise = 0;
    let parentSgstPaise = 0;
    let parentIgstPaise = 0;
    let parentTaxPaise = 0;
    let parentCustomerPayableTaxPaise = 0;

    for (const [merchantId, group] of groups.entries()) {
      const promoAlloc = promo.merchantAllocations.get(merchantId) ?? {
        platformDiscountPaise: 0,
        merchantDiscountPaise: 0,
        totalDiscountPaise: 0,
      };
      const merchantTaxProfile = taxProfileByMerchant.get(merchantId);
      const sellerStateCode = merchantTaxProfile?.stateCode ?? '29';

      let remainingDiscount = promoAlloc.totalDiscountPaise;
      let maxRuleVersion = 1;
      const taxLines = group.items.map((item, idx) => {
        const cls = item.product.taxClassificationId
          ? classificationById.get(item.product.taxClassificationId)
          : undefined;
        if (cls && cls.version > maxRuleVersion) {
          maxRuleVersion = cls.version;
        }
        let itemDiscount = 0;
        if (promoAlloc.totalDiscountPaise > 0 && group.subtotalPaise > 0) {
          if (idx === group.items.length - 1) {
            itemDiscount = Math.min(remainingDiscount, item.lineTotalPaise);
          } else {
            itemDiscount = Math.min(
              Math.floor((promoAlloc.totalDiscountPaise * item.lineTotalPaise) / group.subtotalPaise),
              item.lineTotalPaise,
            );
            remainingDiscount -= itemDiscount;
          }
        }
        return {
          itemKey: item.product.id,
          description: item.product.title,
          quantity: item.quantity,
          unitPricePaise: item.product.pricePaise,
          discountPaise: itemDiscount,
          hsnSacCode: item.product.hsnSacCode ?? cls?.hsnSacCode ?? '999999',
          taxClassificationCode: cls?.code ?? 'UNCLASSIFIED',
          gstRateBps: cls?.gstRateBps ?? 0,
          pricingMode: (item.product.taxPricingMode ?? cls?.pricingMode ?? 'exclusive') as
            | 'exclusive'
            | 'inclusive',
          isExempt: cls?.isExempt ?? false,
          isZeroRated: cls?.isZeroRated ?? false,
        };
      });

      const taxResult = calculateSuborderTax({
        merchantId,
        sellerStateCode,
        customerStateCode,
        registrationType: merchantTaxProfile?.registrationType ?? 'regular',
        lines: taxLines,
      });

      suborderTaxByMerchant.set(merchantId, { taxResult, maxRuleVersion });
      parentTaxableAmountPaise += taxResult.taxableAmountPaise;
      parentCgstPaise += taxResult.cgstPaise;
      parentSgstPaise += taxResult.sgstPaise;
      parentIgstPaise += taxResult.igstPaise;
      parentTaxPaise += taxResult.totalTaxPaise;
      parentCustomerPayableTaxPaise += taxResult.customerPayableTaxPaise;
    }

    const finalTotalPaise = Math.max(
      0,
      parentSubtotalPaise - promo.totalDiscountPaise + parentCustomerPayableTaxPaise,
    );
    const reservationMinutes = input.reservationMinutes ?? DEFAULT_RESERVATION_MINUTES;
    const reservationExpiresAt = new Date(Date.now() + reservationMinutes * 60 * 1000);
    const orderNumber = generateOrderNumber('ORD');
    const taxCalculatedAt = new Date();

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
        taxableAmountPaise: parentTaxableAmountPaise,
        cgstPaise: parentCgstPaise,
        sgstPaise: parentSgstPaise,
        igstPaise: parentIgstPaise,
        taxPaise: parentTaxPaise,
        placeOfSupplyStateCode: customerStateCode,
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

      const subTaxEntry = suborderTaxByMerchant.get(merchantId)!;
      const subTax = subTaxEntry.taxResult;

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
          taxableAmountPaise: subTax.taxableAmountPaise,
          cgstPaise: subTax.cgstPaise,
          sgstPaise: subTax.sgstPaise,
          igstPaise: subTax.igstPaise,
          taxPaise: subTax.totalTaxPaise,
          sellerStateCode: subTax.sellerStateCode,
          placeOfSupplyStateCode: subTax.placeOfSupplyStateCode,
          taxRuleVersion: subTaxEntry.maxRuleVersion,
          taxCalculatedAt,
          commissionRateBps: commission.commissionRateBps,
          commissionPaise: commission.commissionPaise,
          merchantAmountPaise: commission.merchantAmountPaise + subTax.customerPayableTaxPaise,
          status: 'pending',
        })
        .returning();

      if (!createdSuborder) {
        throw new Error('Failed to create merchant suborder');
      }

      await tx.insert(orderItems).values(
        group.items.map((item, idx) => {
          const lineTax = subTax.lines[idx];
          return {
            merchantOrderId: createdSuborder.id,
            productId: item.product.id,
            productName: item.product.title,
            productSku: item.product.sku,
            productSlug: item.product.slug,
            unitPricePaise: item.product.pricePaise,
            quantity: item.quantity,
            lineTotalPaise: item.lineTotalPaise,
            hsnSacCode: lineTax?.hsnSacCode ?? null,
            taxClassificationCode: lineTax?.taxClassificationCode ?? null,
            taxRuleVersion: subTaxEntry.maxRuleVersion,
            taxPricingMode: lineTax?.pricingMode ?? 'exclusive',
            taxableAmountPaise: lineTax?.taxableAmountPaise ?? item.lineTotalPaise,
            gstRateBps: lineTax?.gstRateBps ?? 0,
            cgstPaise: lineTax?.cgstPaise ?? 0,
            sgstPaise: lineTax?.sgstPaise ?? 0,
            igstPaise: lineTax?.igstPaise ?? 0,
            isExempt: lineTax?.isExempt ?? false,
            isZeroRated: lineTax?.isZeroRated ?? false,
            taxPaise: lineTax?.totalTaxPaise ?? 0,
          };
        }),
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
