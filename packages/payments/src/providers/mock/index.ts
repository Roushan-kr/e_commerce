import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { getEnv } from '@ecommerce/config';
import { z } from 'zod';
import {
  type CreatePaymentInput,
  type GetPaymentStatusInput,
  type ParsedWebhookEvent,
  PaymentError,
  type PaymentProvider,
  type PaymentResult,
  type PaymentStatusResult,
  type PaymentVerificationResult,
  type RefundPaymentInput,
  type RefundResult,
  type VerifyPaymentInput,
  type VerifyWebhookInput,
} from '../../types';

const mockWebhookSchema = z.object({
  eventId: z.string().min(1),
  eventType: z.string().min(1),
  providerOrderId: z.string().min(1),
  providerPaymentId: z.string().optional(),
  amountPaise: z.number().int().nonnegative(),
  currency: z.string().default('INR'),
  status: z.enum(['succeeded', 'failed', 'pending']),
  failureCode: z.string().optional(),
  failureMessage: z.string().optional(),
});

export function signMockWebhookPayload(rawBody: string, secret?: string): string {
  const key = secret ?? getEnv().MOCK_WEBHOOK_SECRET;
  return createHmac('sha256', key).update(rawBody).digest('hex');
}

export class MockPaymentProvider implements PaymentProvider {
  readonly name = 'mock' as const;

  constructor(private readonly webhookSecret?: string) {}

  async createPayment(input: CreatePaymentInput): Promise<PaymentResult> {
    const providerOrderId = `mock_ord_${input.attemptId}`;
    return {
      providerOrderId,
      status: 'pending',
      checkoutData: {
        mode: 'mock',
        providerOrderId,
        amountPaise: input.amountPaise,
        currency: input.currency,
      },
    };
  }

  async verifyPayment(input: VerifyPaymentInput): Promise<PaymentVerificationResult> {
    return {
      status: 'succeeded',
      providerPaymentId: input.providerPaymentId ?? `mock_pay_${randomUUID().slice(0, 8)}`,
      amountPaise: input.expectedAmountPaise,
      currency: input.currency,
    };
  }

  async verifyWebhookSignature(input: VerifyWebhookInput): Promise<boolean> {
    const signature =
      input.headers['x-mock-signature'] ?? input.headers['X-Mock-Signature'];
    if (!signature) return false;

    const expected = signMockWebhookPayload(input.rawBody, this.webhookSecret);
    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length) return false;
    return timingSafeEqual(sigBuf, expBuf);
  }

  async parseWebhookEvent(rawBody: string): Promise<ParsedWebhookEvent> {
    const raw = JSON.parse(rawBody) as Record<string, unknown>;
    const parsed = mockWebhookSchema.safeParse(raw);
    if (!parsed.success) {
      throw new PaymentError('VALIDATION_ERROR', 400, 'Invalid mock webhook payload');
    }
    return {
      ...parsed.data,
      rawPayload: raw,
    };
  }

  async refundPayment(input: RefundPaymentInput): Promise<RefundResult> {
    return {
      providerRefundId: `mock_ref_${input.refundId.slice(0, 8)}`,
      status: 'succeeded',
    };
  }

  async getPaymentStatus(_input: GetPaymentStatusInput): Promise<PaymentStatusResult> {
    return { status: 'pending' };
  }
}
