import { createHmac } from 'node:crypto';
import path from 'node:path';
import { addCartItem, clearCart, submitCheckout } from '@ecommerce/commerce';
import { resetEnvCacheForTests } from '@ecommerce/config';
import {
  and,
  createDb,
  eq,
  merchants,
  ne,
  paymentAllocations,
  products,
  users,
} from '@ecommerce/db';
import {
  LedgerError,
  ensureLedgerAccount,
  getPlatformLedgerSummary,
  postBalancedJournal,
} from '@ecommerce/ledger';
import dotenv from 'dotenv';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CashfreePaymentProvider,
  PaymentError,
  initiateOrderPayment,
  initiateRefund,
  processPaymentWebhook,
  reconcileOrderPayments,
  signMockWebhookPayload,
} from '../index';

dotenv.config({ path: path.resolve(import.meta.dirname, '../../../../.env') });

const databaseUrl =
  process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:55432/ecommerce_dev';

describe('Double-entry ledger & payment orchestration', () => {
  const db = createDb(databaseUrl);

  let customerId: string;
  let m1ProductId: string;
  let m2ProductId: string;

  const address = {
    line1: '42 Residency Road',
    city: 'Bengaluru',
    state: 'KA',
    postalCode: '560025',
    country: 'IN',
  };

  beforeAll(async () => {
    const [cust] = await db
      .select()
      .from(users)
      .where(eq(users.email, 'customer@example.com'))
      .limit(1);
    const [m1] = await db.select().from(merchants).where(eq(merchants.slug, 'merchant1')).limit(1);
    const [m2] = await db.select().from(merchants).where(eq(merchants.slug, 'merchant2')).limit(1);
    if (!cust || !m1 || !m2) throw new Error('Seed data missing. Run `pnpm db:seed` first.');

    customerId = cust.id;
    const [p1] = await db
      .select()
      .from(products)
      .where(
        and(
          eq(products.merchantId, m1.id),
          eq(products.status, 'active'),
          ne(products.slug, 'limited-edition-test'),
        ),
      )
      .limit(1);
    const [p2] = await db
      .select()
      .from(products)
      .where(
        and(
          eq(products.merchantId, m2.id),
          eq(products.status, 'active'),
          ne(products.slug, 'limited-edition-test'),
        ),
      )
      .limit(1);
    if (!p1 || !p2) throw new Error('Seeded products missing.');

    if (p1.stockQuantity - p1.reservedQuantity < 5) {
      await db
        .update(products)
        .set({ stockQuantity: p1.reservedQuantity + 10 })
        .where(eq(products.id, p1.id));
    }
    if (p2.stockQuantity - p2.reservedQuantity < 5) {
      await db
        .update(products)
        .set({ stockQuantity: p2.reservedQuantity + 10 })
        .where(eq(products.id, p2.id));
    }

    m1ProductId = p1.id;
    m2ProductId = p2.id;
  });

  afterAll(async () => {
    await clearCart(db, { customerId });
  });

  it('rejects unbalanced double-entry journals', async () => {
    const acctA = await ensureLedgerAccount(db, {
      code: 'TEST_ACCT_A',
      name: 'Test A',
      accountType: 'ASSET',
    });
    const acctB = await ensureLedgerAccount(db, {
      code: 'TEST_ACCT_B',
      name: 'Test B',
      accountType: 'LIABILITY',
    });

    await expect(
      postBalancedJournal(db, {
        referenceType: 'test',
        referenceId: acctA.id,
        idempotencyKey: `unbal-${Date.now()}`,
        description: 'Unbalanced test',
        lines: [
          { accountId: acctA.id, direction: 'DEBIT', amountPaise: 1000 },
          { accountId: acctB.id, direction: 'CREDIT', amountPaise: 900 },
        ],
      }),
    ).rejects.toThrowError(LedgerError);
  });

  it('processes multi-merchant payment webhook idempotently, allocates to suborders, posts balanced ledger, and supports refunds', async () => {
    await clearCart(db, { customerId });
    await addCartItem(db, { customerId }, m1ProductId, 1);
    await addCartItem(db, { customerId }, m2ProductId, 1);

    const checkout = await submitCheckout(db, {
      identity: { customerId },
      customerName: 'Ledger Test Customer',
      customerEmail: 'customer@example.com',
      customerPhone: '9876543210',
      shippingAddress: address,
    });

    const idemKey = `pay-idem-${Date.now()}`;
    const { attempt } = await initiateOrderPayment(db, {
      orderId: checkout.orderId,
      idempotencyKey: idemKey,
      identity: { customerId },
    });

    // Duplicate initiation returns the same attempt
    const dupInit = await initiateOrderPayment(db, {
      orderId: checkout.orderId,
      idempotencyKey: idemKey,
      identity: { customerId },
    });
    expect(dupInit.attempt.id).toBe(attempt.id);

    // 1. Forged webhook signature is rejected
    const forgedBody = JSON.stringify({
      eventId: `evt-forged-${Date.now()}`,
      eventType: 'PAYMENT_SUCCESS',
      providerOrderId: attempt.providerOrderId,
      providerPaymentId: 'mock_pay_forged',
      amountPaise: attempt.amountPaise,
      currency: 'INR',
      status: 'succeeded',
    });

    await expect(
      processPaymentWebhook(db, {
        providerName: 'mock',
        rawBody: forgedBody,
        headers: { 'x-mock-signature': 'invalid_sig' },
      }),
    ).rejects.toThrowError(PaymentError);

    // 2. Amount mismatch webhook is rejected
    const mismatchBody = JSON.stringify({
      eventId: `evt-mismatch-${Date.now()}`,
      eventType: 'PAYMENT_SUCCESS',
      providerOrderId: attempt.providerOrderId,
      providerPaymentId: 'mock_pay_mismatch',
      amountPaise: attempt.amountPaise - 100,
      currency: 'INR',
      status: 'succeeded',
    });

    await expect(
      processPaymentWebhook(db, {
        providerName: 'mock',
        rawBody: mismatchBody,
        headers: { 'x-mock-signature': signMockWebhookPayload(mismatchBody) },
      }),
    ).rejects.toThrowError(/mismatch/i);

    // 3. Valid signed webhook succeeds
    const validEventId = `evt-ok-${Date.now()}`;
    const validBody = JSON.stringify({
      eventId: validEventId,
      eventType: 'PAYMENT_SUCCESS',
      providerOrderId: attempt.providerOrderId,
      providerPaymentId: `mock_pay_${Date.now()}`,
      amountPaise: attempt.amountPaise,
      currency: 'INR',
      status: 'succeeded',
    });
    const validSig = signMockWebhookPayload(validBody);

    const processed = await processPaymentWebhook(db, {
      providerName: 'mock',
      rawBody: validBody,
      headers: { 'x-mock-signature': validSig },
    });
    expect(processed.status).toBe('processed');

    // 4. Duplicate webhook is handled idempotently
    const duplicate = await processPaymentWebhook(db, {
      providerName: 'mock',
      rawBody: validBody,
      headers: { 'x-mock-signature': validSig },
    });
    expect(duplicate.status).toBe('duplicate');

    // 5. Verify allocations and reconciliation
    const allocs = await db
      .select()
      .from(paymentAllocations)
      .where(eq(paymentAllocations.orderId, checkout.orderId));
    expect(allocs.length).toBe(2);

    const report = await reconcileOrderPayments(db, checkout.orderId);
    expect(report.isReconciled).toBe(true);
    expect(report.ledgerDebitsPaise).toBe(checkout.totalPaise);
    expect(report.ledgerCreditsPaise).toBe(checkout.totalPaise);

    // 6. Verify refund creates compensating ledger entries while keeping platform ledger balanced
    const firstAlloc = allocs[0]!;
    const refund = await initiateRefund(db, {
      orderId: checkout.orderId,
      merchantOrderId: firstAlloc.merchantOrderId,
      amountPaise: firstAlloc.grossAmountPaise,
      reason: 'Customer requested cancellation',
      idempotencyKey: `ref-${Date.now()}`,
    });
    expect(refund.status).toBe('succeeded');

    const platformSummary = await getPlatformLedgerSummary(db);
    expect(platformSummary.isBalanced).toBe(true);
  });

  it('verifies Cashfree webhook HMAC-SHA256 base64 signature', async () => {
    process.env.CASHFREE_APP_ID = 'test_app_id';
    process.env.CASHFREE_SECRET_KEY = 'test_secret_key';
    process.env.CASHFREE_WEBHOOK_SECRET = 'test_cf_webhook_secret';
    resetEnvCacheForTests();

    const provider = new CashfreePaymentProvider();
    const rawBody = '{"type":"PAYMENT_SUCCESS_WEBHOOK"}';
    const timestamp = '1733380000';
    const validSig = createHmac('sha256', 'test_cf_webhook_secret')
      .update(`${timestamp}${rawBody}`)
      .digest('base64');

    expect(
      await provider.verifyWebhookSignature({
        rawBody,
        headers: {
          'x-webhook-timestamp': timestamp,
          'x-webhook-signature': validSig,
        },
      }),
    ).toBe(true);

    expect(
      await provider.verifyWebhookSignature({
        rawBody,
        headers: {
          'x-webhook-timestamp': timestamp,
          'x-webhook-signature': 'tampered',
        },
      }),
    ).toBe(false);
  });
});
