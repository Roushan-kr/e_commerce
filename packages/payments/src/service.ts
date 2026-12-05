import { randomUUID } from 'node:crypto';
import {
  type CartIdentity,
  commitOrderReservations,
  releaseOrderReservations,
} from '@ecommerce/commerce';
import { getEnv } from '@ecommerce/config';
import {
  type Database,
  type Order,
  type PaymentAttempt,
  and,
  eq,
  merchantOrders,
  orders,
  paymentAllocations,
  paymentAttempts,
  refunds,
  webhookEvents,
} from '@ecommerce/db';
import { recordPaymentCaptureLedger, recordRefundLedger } from '@ecommerce/ledger';
import { consumeCouponRedemptionsTx } from '@ecommerce/promotions';
import { CashfreePaymentProvider } from './providers/cashfree';
import { MockPaymentProvider } from './providers/mock';
import { PaymentError, type PaymentProvider } from './types';

export function getConfiguredPaymentProvider(): PaymentProvider {
  const env = getEnv();
  if (env.PAYMENT_PROVIDER === 'cashfree') {
    return new CashfreePaymentProvider();
  }
  return new MockPaymentProvider(env.MOCK_WEBHOOK_SECRET);
}

export function getPaymentProviderByName(name: 'mock' | 'cashfree'): PaymentProvider {
  if (name === 'cashfree') {
    return new CashfreePaymentProvider();
  }
  return new MockPaymentProvider(getEnv().MOCK_WEBHOOK_SECRET);
}

function assertOrderOwnership(order: Order, identity: CartIdentity): void {
  const ownsByCustomer = Boolean(identity.customerId && order.customerId === identity.customerId);
  const ownsByGuest = Boolean(
    !identity.customerId &&
      identity.guestTokenHash &&
      order.guestTokenHash === identity.guestTokenHash,
  );
  if (!ownsByCustomer && !ownsByGuest) {
    throw new PaymentError('FORBIDDEN', 403, 'You do not have access to this order');
  }
}

export async function initiateOrderPayment(
  db: Database,
  input: {
    orderId: string;
    idempotencyKey: string;
    identity?: CartIdentity;
    provider?: PaymentProvider;
  },
): Promise<{ attempt: PaymentAttempt; checkoutData: Record<string, unknown> }> {
  const [existingAttempt] = await db
    .select()
    .from(paymentAttempts)
    .where(eq(paymentAttempts.idempotencyKey, input.idempotencyKey))
    .limit(1);

  if (existingAttempt) {
    return {
      attempt: existingAttempt,
      checkoutData: {
        mode: existingAttempt.provider,
        providerOrderId: existingAttempt.providerOrderId,
        amountPaise: existingAttempt.amountPaise,
        currency: existingAttempt.currency,
      },
    };
  }

  const [order] = await db.select().from(orders).where(eq(orders.id, input.orderId)).limit(1);
  if (!order) {
    throw new PaymentError('NOT_FOUND', 404, 'Order not found');
  }

  if (input.identity) {
    assertOrderOwnership(order, input.identity);
  }

  if (order.paymentStatus !== 'pending') {
    throw new PaymentError('CONFLICT', 409, `Order payment is already ${order.paymentStatus}`);
  }

  if (order.reservationExpiresAt.getTime() <= Date.now()) {
    throw new PaymentError('EXPIRED_RESERVATION', 409, 'Order reservation has expired');
  }

  const provider = input.provider ?? getConfiguredPaymentProvider();
  const attemptId = randomUUID();

  const providerResult = await provider.createPayment({
    orderId: order.id,
    orderNumber: order.orderNumber,
    attemptId,
    amountPaise: order.totalPaise,
    currency: order.currency,
    customerName: order.customerName,
    customerEmail: order.customerEmail,
    customerPhone: order.customerPhone,
  });

  const [attempt] = await db
    .insert(paymentAttempts)
    .values({
      id: attemptId,
      orderId: order.id,
      provider: provider.name,
      providerOrderId: providerResult.providerOrderId,
      idempotencyKey: input.idempotencyKey,
      amountPaise: order.totalPaise,
      currency: order.currency,
      status: providerResult.status,
      expiresAt: order.reservationExpiresAt,
    })
    .returning();

  if (!attempt) {
    throw new Error('Failed to create payment attempt');
  }

  return { attempt, checkoutData: providerResult.checkoutData };
}

type DbOrTx = Pick<Database, 'select' | 'insert' | 'update' | 'delete'>;

async function settleAttemptSuccessTx(
  tx: DbOrTx,
  input: {
    attempt: PaymentAttempt;
    providerPaymentId?: string;
    amountPaise: number;
    currency: string;
  },
): Promise<{ expired: boolean; order: Order; attempt: PaymentAttempt }> {
  const { attempt } = input;
  const [order] = await tx.select().from(orders).where(eq(orders.id, attempt.orderId)).limit(1);
  if (!order) {
    throw new PaymentError('NOT_FOUND', 404, 'Order not found');
  }

  if (input.amountPaise !== attempt.amountPaise || input.currency !== attempt.currency) {
    throw new PaymentError(
      'AMOUNT_MISMATCH',
      400,
      `Payment amount/currency mismatch: expected ${attempt.amountPaise} ${attempt.currency}, got ${input.amountPaise} ${input.currency}`,
    );
  }

  // Idempotent: already succeeded
  if (attempt.status === 'succeeded' || order.paymentStatus === 'paid') {
    return { expired: false, order, attempt };
  }

  if (order.reservationExpiresAt.getTime() <= Date.now()) {
    await releaseOrderReservations(tx, order.id, 'expired');
    const [expiredAttempt] = await tx
      .update(paymentAttempts)
      .set({
        status: 'expired',
        failureCode: 'EXPIRED_RESERVATION',
        failureMessage: 'Inventory reservation expired before payment completion',
        updatedAt: new Date(),
      })
      .where(eq(paymentAttempts.id, attempt.id))
      .returning();
    const [cancelledOrder] = await tx
      .update(orders)
      .set({ status: 'cancelled', paymentStatus: 'failed', updatedAt: new Date() })
      .where(eq(orders.id, order.id))
      .returning();
    await tx
      .update(merchantOrders)
      .set({ status: 'cancelled', updatedAt: new Date() })
      .where(eq(merchantOrders.orderId, order.id));

    return {
      expired: true,
      order: cancelledOrder ?? order,
      attempt: expiredAttempt ?? attempt,
    };
  }

  await commitOrderReservations(tx, order.id);

  const [updatedAttempt] = await tx
    .update(paymentAttempts)
    .set({
      status: 'succeeded',
      providerPaymentId: input.providerPaymentId ?? attempt.providerPaymentId,
      updatedAt: new Date(),
    })
    .where(eq(paymentAttempts.id, attempt.id))
    .returning();

  const [updatedOrder] = await tx
    .update(orders)
    .set({ status: 'confirmed', paymentStatus: 'paid', updatedAt: new Date() })
    .where(eq(orders.id, order.id))
    .returning();

  await tx
    .update(merchantOrders)
    .set({ status: 'confirmed', updatedAt: new Date() })
    .where(eq(merchantOrders.orderId, order.id));

  // Create payment_allocations using commission snapshots already recorded on merchant_orders
  const suborders = await tx
    .select()
    .from(merchantOrders)
    .where(eq(merchantOrders.orderId, order.id));

  const allocationInputs = [];
  for (const sub of suborders) {
    await tx
      .insert(paymentAllocations)
      .values({
        paymentAttemptId: attempt.id,
        orderId: order.id,
        merchantOrderId: sub.id,
        merchantId: sub.merchantId,
        grossAmountPaise: sub.commissionPaise + sub.merchantAmountPaise,
        commissionPaise: sub.commissionPaise,
        merchantPayablePaise: sub.merchantAmountPaise,
        currency: order.currency,
      })
      .onConflictDoNothing({
        target: [paymentAllocations.paymentAttemptId, paymentAllocations.merchantOrderId],
      });

    const [alloc] = await tx
      .select()
      .from(paymentAllocations)
      .where(
        and(
          eq(paymentAllocations.paymentAttemptId, attempt.id),
          eq(paymentAllocations.merchantOrderId, sub.id),
        ),
      )
      .limit(1);

    if (alloc) {
      allocationInputs.push({
        paymentAllocationId: alloc.id,
        merchantOrderId: sub.id,
        merchantId: sub.merchantId,
        grossAmountPaise: alloc.grossAmountPaise,
        commissionPaise: alloc.commissionPaise,
        merchantPayablePaise: alloc.merchantPayablePaise,
      });
    }
  }

  await recordPaymentCaptureLedger(tx, {
    paymentAttemptId: attempt.id,
    orderId: order.id,
    totalPaise: order.totalPaise,
    platformDiscountPaise: order.platformDiscountPaise,
    currency: order.currency,
    allocations: allocationInputs,
  });

  await consumeCouponRedemptionsTx(tx, order.id);

  return {
    expired: false,
    order: updatedOrder ?? order,
    attempt: updatedAttempt ?? attempt,
  };
}

async function failAttemptTx(
  tx: DbOrTx,
  input: {
    attempt: PaymentAttempt;
    failureCode?: string;
    failureMessage?: string;
  },
): Promise<{ order: Order; attempt: PaymentAttempt }> {
  const [order] = await tx
    .select()
    .from(orders)
    .where(eq(orders.id, input.attempt.orderId))
    .limit(1);
  if (!order) {
    throw new PaymentError('NOT_FOUND', 404, 'Order not found');
  }

  if (order.paymentStatus === 'paid') {
    return { order, attempt: input.attempt };
  }

  await releaseOrderReservations(tx, order.id, 'released');

  const [updatedAttempt] = await tx
    .update(paymentAttempts)
    .set({
      status: 'failed',
      failureCode: input.failureCode ?? 'PAYMENT_FAILED',
      failureMessage: input.failureMessage ?? 'Payment failed',
      updatedAt: new Date(),
    })
    .where(eq(paymentAttempts.id, input.attempt.id))
    .returning();

  const [updatedOrder] = await tx
    .update(orders)
    .set({ status: 'cancelled', paymentStatus: 'failed', updatedAt: new Date() })
    .where(eq(orders.id, order.id))
    .returning();

  await tx
    .update(merchantOrders)
    .set({ status: 'cancelled', updatedAt: new Date() })
    .where(eq(merchantOrders.orderId, order.id));

  return {
    order: updatedOrder ?? order,
    attempt: updatedAttempt ?? input.attempt,
  };
}

export async function verifyAndSettlePayment(
  db: Database,
  input: {
    paymentAttemptId: string;
    identity?: CartIdentity;
    provider?: PaymentProvider;
    simulateOutcome?: 'succeeded' | 'failed';
  },
): Promise<{ order: Order; attempt: PaymentAttempt }> {
  const [attempt] = await db
    .select()
    .from(paymentAttempts)
    .where(eq(paymentAttempts.id, input.paymentAttemptId))
    .limit(1);

  if (!attempt) {
    throw new PaymentError('NOT_FOUND', 404, 'Payment attempt not found');
  }

  const [order] = await db.select().from(orders).where(eq(orders.id, attempt.orderId)).limit(1);
  if (!order) {
    throw new PaymentError('NOT_FOUND', 404, 'Order not found');
  }

  if (input.identity) {
    assertOrderOwnership(order, input.identity);
  }

  if (attempt.status === 'succeeded') {
    return { order, attempt };
  }

  const provider = input.provider ?? getPaymentProviderByName(attempt.provider);
  const verification =
    provider.name === 'mock' && input.simulateOutcome
      ? {
          status: input.simulateOutcome,
          providerPaymentId: `mock_pay_${attempt.id.slice(0, 8)}`,
          amountPaise: attempt.amountPaise,
          currency: attempt.currency,
        }
      : await provider.verifyPayment({
          providerOrderId: attempt.providerOrderId,
          providerPaymentId: attempt.providerPaymentId ?? undefined,
          expectedAmountPaise: attempt.amountPaise,
          currency: attempt.currency,
        });

  if (verification.status === 'pending') {
    return { order, attempt };
  }

  if (verification.status === 'failed') {
    return db.transaction((tx) =>
      failAttemptTx(tx, {
        attempt,
        failureCode: verification.failureCode,
        failureMessage: verification.failureMessage,
      }),
    );
  }

  const settled = await db.transaction((tx) =>
    settleAttemptSuccessTx(tx, {
      attempt,
      providerPaymentId: verification.providerPaymentId,
      amountPaise: verification.amountPaise,
      currency: verification.currency,
    }),
  );

  if (settled.expired) {
    throw new PaymentError(
      'EXPIRED_RESERVATION',
      409,
      'Inventory reservation expired before payment completion',
    );
  }

  return { order: settled.order, attempt: settled.attempt };
}

export async function processPaymentWebhook(
  db: Database,
  input: {
    providerName: 'mock' | 'cashfree';
    rawBody: string;
    headers: Record<string, string | undefined>;
    provider?: PaymentProvider;
  },
): Promise<{ status: 'processed' | 'duplicate' | 'ignored'; eventId: string }> {
  const provider = input.provider ?? getPaymentProviderByName(input.providerName);
  const signatureValid = await provider.verifyWebhookSignature({
    rawBody: input.rawBody,
    headers: input.headers,
  });

  if (!signatureValid) {
    const fallbackPayload = (() => {
      try {
        return JSON.parse(input.rawBody) as Record<string, unknown>;
      } catch {
        return { raw: input.rawBody };
      }
    })();

    await db
      .insert(webhookEvents)
      .values({
        provider: provider.name,
        eventId: `invalid_${randomUUID()}`,
        eventType: 'INVALID_SIGNATURE',
        signatureValid: false,
        rawPayload: fallbackPayload,
        processingStatus: 'failed',
        errorMessage: 'Webhook signature verification failed',
      })
      .onConflictDoNothing();

    throw new PaymentError('INVALID_SIGNATURE', 401, 'Invalid webhook signature');
  }

  const parsed = await provider.parseWebhookEvent(input.rawBody);

  const insertedEvents = await db
    .insert(webhookEvents)
    .values({
      provider: provider.name,
      eventId: parsed.eventId,
      eventType: parsed.eventType,
      signatureValid: true,
      rawPayload: parsed.rawPayload,
      processingStatus: 'received',
    })
    .onConflictDoNothing({
      target: [webhookEvents.provider, webhookEvents.eventId],
    })
    .returning();

  if (insertedEvents.length === 0) {
    return { status: 'duplicate', eventId: parsed.eventId };
  }

  const webhookRow = insertedEvents[0]!;

  try {
    const [attempt] = await db
      .select()
      .from(paymentAttempts)
      .where(
        and(
          eq(paymentAttempts.provider, provider.name),
          eq(paymentAttempts.providerOrderId, parsed.providerOrderId),
        ),
      )
      .limit(1);

    if (!attempt) {
      await db
        .update(webhookEvents)
        .set({
          processingStatus: 'ignored',
          errorMessage: `No payment attempt found for ${parsed.providerOrderId}`,
          processedAt: new Date(),
        })
        .where(eq(webhookEvents.id, webhookRow.id));
      return { status: 'ignored', eventId: parsed.eventId };
    }

    if (parsed.status === 'succeeded') {
      const settled = await db.transaction((tx) =>
        settleAttemptSuccessTx(tx, {
          attempt,
          providerPaymentId: parsed.providerPaymentId,
          amountPaise: parsed.amountPaise,
          currency: parsed.currency,
        }),
      );

      if (settled.expired) {
        await db
          .update(webhookEvents)
          .set({
            processingStatus: 'failed',
            errorMessage: 'Reservation expired before webhook settlement',
            processedAt: new Date(),
          })
          .where(eq(webhookEvents.id, webhookRow.id));
        throw new PaymentError(
          'EXPIRED_RESERVATION',
          409,
          'Reservation expired before webhook settlement',
        );
      }
    } else if (parsed.status === 'failed') {
      await db.transaction((tx) =>
        failAttemptTx(tx, {
          attempt,
          failureCode: parsed.failureCode,
          failureMessage: parsed.failureMessage,
        }),
      );
    }

    await db
      .update(webhookEvents)
      .set({ processingStatus: 'processed', processedAt: new Date() })
      .where(eq(webhookEvents.id, webhookRow.id));

    return { status: 'processed', eventId: parsed.eventId };
  } catch (err) {
    await db
      .update(webhookEvents)
      .set({
        processingStatus: 'failed',
        errorMessage: err instanceof Error ? err.message : 'Unknown error',
        processedAt: new Date(),
      })
      .where(eq(webhookEvents.id, webhookRow.id));
    throw err;
  }
}

export async function initiateRefund(
  db: Database,
  input: {
    orderId: string;
    merchantOrderId: string;
    amountPaise: number;
    reason?: string;
    idempotencyKey: string;
    provider?: PaymentProvider;
  },
) {
  const [existingRefund] = await db
    .select()
    .from(refunds)
    .where(eq(refunds.idempotencyKey, input.idempotencyKey))
    .limit(1);

  if (existingRefund) {
    return existingRefund;
  }

  if (!Number.isSafeInteger(input.amountPaise) || input.amountPaise <= 0) {
    throw new PaymentError('VALIDATION_ERROR', 400, 'Refund amount must be positive integer paise');
  }

  const [order] = await db.select().from(orders).where(eq(orders.id, input.orderId)).limit(1);
  if (!order) {
    throw new PaymentError('NOT_FOUND', 404, 'Order not found');
  }
  if (order.paymentStatus !== 'paid' && order.paymentStatus !== 'partially_refunded') {
    throw new PaymentError('CONFLICT', 409, 'Only paid orders can be refunded');
  }

  const [suborder] = await db
    .select()
    .from(merchantOrders)
    .where(
      and(
        eq(merchantOrders.id, input.merchantOrderId),
        eq(merchantOrders.orderId, input.orderId),
      ),
    )
    .limit(1);

  if (!suborder) {
    throw new PaymentError('NOT_FOUND', 404, 'Merchant suborder not found');
  }

  if (input.amountPaise > suborder.subtotalPaise) {
    throw new PaymentError('VALIDATION_ERROR', 400, 'Refund exceeds merchant suborder subtotal');
  }

  const [attempt] = await db
    .select()
    .from(paymentAttempts)
    .where(and(eq(paymentAttempts.orderId, order.id), eq(paymentAttempts.status, 'succeeded')))
    .limit(1);

  if (!attempt) {
    throw new PaymentError('CONFLICT', 409, 'No succeeded payment attempt found for order');
  }

  // Proportional commission reversal using integer arithmetic
  const commissionReversedPaise = Math.floor(
    (input.amountPaise * suborder.commissionRateBps + 5000) / 10000,
  );
  const merchantDeductionPaise = input.amountPaise - commissionReversedPaise;

  const refundId = randomUUID();
  const provider = input.provider ?? getPaymentProviderByName(attempt.provider);
  const providerRefund = await provider.refundPayment({
    providerOrderId: attempt.providerOrderId,
    providerPaymentId: attempt.providerPaymentId,
    refundId,
    amountPaise: input.amountPaise,
    currency: order.currency,
    reason: input.reason,
  });

  return db.transaction(async (tx) => {
    const [createdRefund] = await tx
      .insert(refunds)
      .values({
        id: refundId,
        orderId: order.id,
        merchantOrderId: suborder.id,
        paymentAttemptId: attempt.id,
        provider: attempt.provider,
        providerRefundId: providerRefund.providerRefundId,
        idempotencyKey: input.idempotencyKey,
        amountPaise: input.amountPaise,
        commissionReversedPaise,
        merchantDeductionPaise,
        currency: order.currency,
        status: providerRefund.status,
        reason: input.reason ?? null,
      })
      .returning();

    if (!createdRefund) {
      throw new Error('Failed to create refund record');
    }

    if (providerRefund.status === 'succeeded') {
      await recordRefundLedger(tx, {
        refundId: createdRefund.id,
        merchantId: suborder.merchantId,
        grossRefundPaise: input.amountPaise,
        commissionReversedPaise,
        merchantDeductionPaise,
        currency: order.currency,
      });

      const nextPaymentStatus =
        input.amountPaise === order.totalPaise ? 'refunded' : 'partially_refunded';
      await tx
        .update(orders)
        .set({ paymentStatus: nextPaymentStatus, updatedAt: new Date() })
        .where(eq(orders.id, order.id));
    }

    return createdRefund;
  });
}
