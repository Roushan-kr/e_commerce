import { createHmac, timingSafeEqual } from 'node:crypto';
import { getEnv } from '@ecommerce/config';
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

const CASHFREE_API_VERSION = '2023-08-01';

export class CashfreePaymentProvider implements PaymentProvider {
  readonly name = 'cashfree' as const;

  private getConfig() {
    const env = getEnv();
    if (!env.CASHFREE_APP_ID || !env.CASHFREE_SECRET_KEY) {
      throw new PaymentError(
        'PROVIDER_ERROR',
        500,
        'Cashfree credentials (CASHFREE_APP_ID, CASHFREE_SECRET_KEY) are not configured',
      );
    }
    const baseUrl =
      env.CASHFREE_ENV === 'production'
        ? 'https://api.cashfree.com/pg'
        : 'https://sandbox.cashfree.com/pg';

    return {
      baseUrl,
      appId: env.CASHFREE_APP_ID,
      secretKey: env.CASHFREE_SECRET_KEY,
      webhookSecret: env.CASHFREE_WEBHOOK_SECRET ?? env.CASHFREE_SECRET_KEY,
    };
  }

  private headers(appId: string, secretKey: string) {
    return {
      'Content-Type': 'application/json',
      'x-api-version': CASHFREE_API_VERSION,
      'x-client-id': appId,
      'x-client-secret': secretKey,
    };
  }

  async createPayment(input: CreatePaymentInput): Promise<PaymentResult> {
    const cfg = this.getConfig();
    const providerOrderId = `cf_${input.attemptId.replace(/-/g, '').slice(0, 24)}`;

    const res = await fetch(`${cfg.baseUrl}/orders`, {
      method: 'POST',
      headers: this.headers(cfg.appId, cfg.secretKey),
      body: JSON.stringify({
        order_id: providerOrderId,
        order_amount: Number((input.amountPaise / 100).toFixed(2)),
        order_currency: input.currency,
        customer_details: {
          customer_id: input.orderId,
          customer_name: input.customerName,
          customer_email: input.customerEmail,
          customer_phone: input.customerPhone,
        },
      }),
    });

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      throw new PaymentError(
        'PROVIDER_ERROR',
        502,
        String(data.message ?? 'Cashfree create order failed'),
      );
    }

    return {
      providerOrderId,
      status: 'pending',
      checkoutData: {
        mode: 'cashfree',
        cfOrderId: data.cf_order_id,
        paymentSessionId: data.payment_session_id,
        providerOrderId,
      },
    };
  }

  async verifyPayment(input: VerifyPaymentInput): Promise<PaymentVerificationResult> {
    const cfg = this.getConfig();
    const res = await fetch(`${cfg.baseUrl}/orders/${input.providerOrderId}/payments`, {
      method: 'GET',
      headers: this.headers(cfg.appId, cfg.secretKey),
    });

    if (!res.ok) {
      throw new PaymentError('PROVIDER_ERROR', 502, 'Cashfree payment verification failed');
    }

    const payments = (await res.json()) as Array<Record<string, unknown>>;
    const succeeded = payments.find((p) => p.payment_status === 'SUCCESS');
    if (succeeded) {
      const amountPaise = Math.round(Number(succeeded.payment_amount ?? 0) * 100);
      return {
        status: 'succeeded',
        providerPaymentId: String(succeeded.cf_payment_id ?? ''),
        amountPaise,
        currency: String(succeeded.payment_currency ?? input.currency),
      };
    }

    const failed = payments.find((p) => p.payment_status === 'FAILED');
    if (failed) {
      return {
        status: 'failed',
        providerPaymentId: String(failed.cf_payment_id ?? ''),
        amountPaise: 0,
        currency: input.currency,
        failureCode: 'CASHFREE_FAILED',
        failureMessage: String(failed.payment_message ?? 'Payment failed'),
      };
    }

    return {
      status: 'pending',
      amountPaise: 0,
      currency: input.currency,
    };
  }

  async verifyWebhookSignature(input: VerifyWebhookInput): Promise<boolean> {
    const cfg = this.getConfig();
    const signature =
      input.headers['x-webhook-signature'] ?? input.headers['X-Webhook-Signature'];
    const timestamp =
      input.headers['x-webhook-timestamp'] ?? input.headers['X-Webhook-Timestamp'];

    if (!signature || !timestamp) return false;

    const expected = createHmac('sha256', cfg.webhookSecret)
      .update(`${timestamp}${input.rawBody}`)
      .digest('base64');

    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length) return false;
    return timingSafeEqual(sigBuf, expBuf);
  }

  async parseWebhookEvent(rawBody: string): Promise<ParsedWebhookEvent> {
    const raw = JSON.parse(rawBody) as Record<string, unknown>;
    const data = (raw.data ?? {}) as Record<string, unknown>;
    const order = (data.order ?? {}) as Record<string, unknown>;
    const payment = (data.payment ?? {}) as Record<string, unknown>;

    const eventType = String(raw.type ?? 'UNKNOWN');
    const providerOrderId = String(order.order_id ?? '');
    const providerPaymentId = payment.cf_payment_id ? String(payment.cf_payment_id) : undefined;
    const amountPaise = Math.round(Number(payment.payment_amount ?? order.order_amount ?? 0) * 100);
    const currency = String(payment.payment_currency ?? order.order_currency ?? 'INR');

    const paymentStatus = String(payment.payment_status ?? '');
    const status: ParsedWebhookEvent['status'] =
      paymentStatus === 'SUCCESS'
        ? 'succeeded'
        : paymentStatus === 'FAILED'
          ? 'failed'
          : 'pending';

    return {
      eventId: String(raw.event_time ?? `${providerOrderId}:${providerPaymentId ?? eventType}`),
      eventType,
      providerOrderId,
      providerPaymentId,
      amountPaise,
      currency,
      status,
      rawPayload: raw,
    };
  }

  async refundPayment(input: RefundPaymentInput): Promise<RefundResult> {
    const cfg = this.getConfig();
    const res = await fetch(`${cfg.baseUrl}/orders/${input.providerOrderId}/refunds`, {
      method: 'POST',
      headers: this.headers(cfg.appId, cfg.secretKey),
      body: JSON.stringify({
        refund_id: input.refundId,
        refund_amount: Number((input.amountPaise / 100).toFixed(2)),
        refund_note: input.reason ?? 'Order refund',
      }),
    });

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      throw new PaymentError(
        'PROVIDER_ERROR',
        502,
        String(data.message ?? 'Cashfree refund failed'),
      );
    }

    return {
      providerRefundId: String(data.cf_refund_id ?? input.refundId),
      status: data.refund_status === 'SUCCESS' ? 'succeeded' : 'pending',
    };
  }

  async getPaymentStatus(input: GetPaymentStatusInput): Promise<PaymentStatusResult> {
    const verification = await this.verifyPayment({
      providerOrderId: input.providerOrderId,
      expectedAmountPaise: 0,
      currency: 'INR',
    });
    return {
      status: verification.status === 'succeeded' ? 'succeeded' : verification.status === 'failed' ? 'failed' : 'pending',
      providerPaymentId: verification.providerPaymentId,
    };
  }
}
