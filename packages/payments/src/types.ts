import type { PaymentAttemptStatus, PaymentProviderName } from '@ecommerce/db';

export type PaymentErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'CONFLICT'
  | 'INVALID_SIGNATURE'
  | 'AMOUNT_MISMATCH'
  | 'EXPIRED_RESERVATION'
  | 'PROVIDER_ERROR';

export class PaymentError extends Error {
  constructor(
    public readonly code: PaymentErrorCode,
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'PaymentError';
  }
}

export interface CreatePaymentInput {
  orderId: string;
  orderNumber: string;
  attemptId: string;
  amountPaise: number;
  currency: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
}

export interface PaymentResult {
  providerOrderId: string;
  status: Extract<PaymentAttemptStatus, 'created' | 'pending'>;
  checkoutData: Record<string, unknown>;
}

export interface VerifyPaymentInput {
  providerOrderId: string;
  providerPaymentId?: string;
  expectedAmountPaise: number;
  currency: string;
}

export interface PaymentVerificationResult {
  status: 'succeeded' | 'failed' | 'pending';
  providerPaymentId?: string;
  amountPaise: number;
  currency: string;
  failureCode?: string;
  failureMessage?: string;
}

export interface VerifyWebhookInput {
  rawBody: string;
  headers: Record<string, string | undefined>;
}

export interface ParsedWebhookEvent {
  eventId: string;
  eventType: string;
  providerOrderId: string;
  providerPaymentId?: string;
  amountPaise: number;
  currency: string;
  status: 'succeeded' | 'failed' | 'pending';
  failureCode?: string;
  failureMessage?: string;
  rawPayload: Record<string, unknown>;
}

export interface RefundPaymentInput {
  providerOrderId: string;
  providerPaymentId?: string | null;
  refundId: string;
  amountPaise: number;
  currency: string;
  reason?: string;
}

export interface RefundResult {
  providerRefundId: string;
  status: 'pending' | 'succeeded' | 'failed';
}

export interface GetPaymentStatusInput {
  providerOrderId: string;
}

export interface PaymentStatusResult {
  status: PaymentAttemptStatus;
  providerPaymentId?: string;
}

export interface PaymentProvider {
  readonly name: PaymentProviderName;
  createPayment(input: CreatePaymentInput): Promise<PaymentResult>;
  verifyPayment(input: VerifyPaymentInput): Promise<PaymentVerificationResult>;
  verifyWebhookSignature(input: VerifyWebhookInput): Promise<boolean>;
  parseWebhookEvent(rawBody: string): Promise<ParsedWebhookEvent>;
  refundPayment(input: RefundPaymentInput): Promise<RefundResult>;
  getPaymentStatus(input: GetPaymentStatusInput): Promise<PaymentStatusResult>;
}
