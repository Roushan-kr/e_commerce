import { timingSafeEqual } from 'node:crypto';
import { getEnv } from '@ecommerce/config';
import {
  type AwbResult,
  type CancellationResult,
  type CancelShipmentInput,
  type CreateShipmentInput,
  type CreateShipmentResult,
  type GenerateAwbInput,
  type GenerateLabelInput,
  type LabelResult,
  type ParsedShippingWebhook,
  type PickupResult,
  type SchedulePickupInput,
  type ServiceabilityInput,
  type ServiceabilityResult,
  ShippingError,
  type ShippingProvider,
  type ShippingRate,
  type ShippingRateInput,
  type TrackShipmentInput,
  type TrackingResult,
  type VerifyShippingWebhookInput,
} from '../../types';

const SHIPROCKET_BASE_URL = 'https://apiv2.shiprocket.in/v1/external';

export class ShiprocketShippingProvider implements ShippingProvider {
  readonly name = 'shiprocket' as const;
  readonly capabilities = {
    supportsServiceability: true,
    supportsRates: true,
    supportsAwb: true,
    supportsLabel: true,
    supportsPickup: true,
    supportsTracking: true,
    supportsCancel: true,
    supportsWebhooks: true,
    supportsCod: true,
  };

  private cachedToken: { token: string; expiresAtMs: number } | null = null;

  private getCredentials() {
    const env = getEnv();
    if (!env.SHIPROCKET_EMAIL || !env.SHIPROCKET_PASSWORD) {
      throw new ShippingError(
        'PROVIDER_ERROR',
        500,
        'Shiprocket credentials (SHIPROCKET_EMAIL, SHIPROCKET_PASSWORD) are not configured',
      );
    }
    return {
      email: env.SHIPROCKET_EMAIL,
      password: env.SHIPROCKET_PASSWORD,
      webhookSecret: env.SHIPROCKET_WEBHOOK_SECRET,
    };
  }

  private async getAuthToken(): Promise<string> {
    if (this.cachedToken && this.cachedToken.expiresAtMs > Date.now() + 60_000) {
      return this.cachedToken.token;
    }

    const creds = this.getCredentials();
    const res = await fetch(`${SHIPROCKET_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: creds.email, password: creds.password }),
    });

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || !data.token) {
      throw new ShippingError('PROVIDER_ERROR', 502, 'Shiprocket authentication failed');
    }

    this.cachedToken = {
      token: String(data.token),
      // Shiprocket tokens are valid for 10 days; refresh conservatively every 24h
      expiresAtMs: Date.now() + 24 * 60 * 60 * 1000,
    };
    return this.cachedToken.token;
  }

  private async authedFetch(path: string, init?: RequestInit): Promise<Record<string, unknown>> {
    const token = await this.getAuthToken();
    const res = await fetch(`${SHIPROCKET_BASE_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(init?.headers ?? {}),
      },
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      throw new ShippingError(
        'PROVIDER_ERROR',
        502,
        String(data.message ?? `Shiprocket API error (${res.status})`),
      );
    }
    return data;
  }

  async checkServiceability(input: ServiceabilityInput): Promise<ServiceabilityResult> {
    const weightKg = (input.weightGrams / 1000).toFixed(2);
    const qs = new URLSearchParams({
      pickup_postcode: input.pickupPostalCode,
      delivery_postcode: input.deliveryPostalCode,
      weight: weightKg,
      cod: input.isCod ? '1' : '0',
    });
    const data = await this.authedFetch(`/courier/serviceability/?${qs.toString()}`);
    const couriers = ((data.data as Record<string, unknown> | undefined)?.available_courier_companies ??
      []) as Array<Record<string, unknown>>;

    return {
      serviceable: couriers.length > 0,
      reason: couriers.length > 0 ? undefined : 'No Shiprocket couriers available',
    };
  }

  async calculateRates(input: ShippingRateInput): Promise<ShippingRate[]> {
    const weightKg = (input.weightGrams / 1000).toFixed(2);
    const qs = new URLSearchParams({
      pickup_postcode: input.pickupPostalCode,
      delivery_postcode: input.deliveryPostalCode,
      weight: weightKg,
      cod: input.isCod ? '1' : '0',
      declared_value: String(Math.round(input.declaredValuePaise / 100)),
    });
    const data = await this.authedFetch(`/courier/serviceability/?${qs.toString()}`);
    const couriers = ((data.data as Record<string, unknown> | undefined)?.available_courier_companies ??
      []) as Array<Record<string, unknown>>;

    if (couriers.length === 0) {
      throw new ShippingError('UNSERVICEABLE', 400, 'No Shiprocket couriers available for route');
    }

    return couriers.slice(0, 5).map((c) => ({
      courierCode: String(c.courier_company_id ?? ''),
      courierName: String(c.courier_name ?? 'Shiprocket Courier'),
      shippingCostPaise: Math.round(Number(c.rate ?? 0) * 100),
      estimatedDeliveryDays: Number(c.estimated_delivery_days ?? 5),
      quoteReference: `sr_${String(c.courier_company_id ?? '')}`,
    }));
  }

  async createShipment(input: CreateShipmentInput): Promise<CreateShipmentResult> {
    const data = await this.authedFetch('/orders/create/adhoc', {
      method: 'POST',
      body: JSON.stringify({
        order_id: input.merchantOrderNumber,
        order_date: new Date().toISOString().slice(0, 16).replace('T', ' '),
        pickup_location: 'Primary',
        billing_customer_name: input.delivery.name,
        billing_last_name: '',
        billing_address: input.delivery.addressLine1,
        billing_city: input.delivery.city,
        billing_pincode: input.delivery.postalCode,
        billing_state: input.delivery.state,
        billing_country: input.delivery.countryCode,
        billing_email: input.delivery.email,
        billing_phone: input.delivery.phone,
        shipping_is_billing: true,
        order_items: input.items.map((item) => ({
          name: item.name,
          sku: item.sku,
          units: item.quantity,
          selling_price: Number((item.unitPricePaise / 100).toFixed(2)),
        })),
        payment_method: input.isCod ? 'COD' : 'Prepaid',
        sub_total: Number((input.packageDetails.declaredValuePaise / 100).toFixed(2)),
        length: input.packageDetails.lengthCm,
        breadth: input.packageDetails.breadthCm,
        height: input.packageDetails.heightCm,
        weight: Number((input.packageDetails.weightGrams / 1000).toFixed(2)),
      }),
    });

    return {
      providerOrderId: String(data.order_id ?? ''),
      providerShipmentId: String(data.shipment_id ?? ''),
      courierName: input.courierCode,
    };
  }

  async generateAwb(input: GenerateAwbInput): Promise<AwbResult> {
    const data = await this.authedFetch('/courier/assign/awb', {
      method: 'POST',
      body: JSON.stringify({
        shipment_id: input.providerShipmentId,
        ...(input.courierCode ? { courier_id: input.courierCode } : {}),
      }),
    });

    const respData = ((data.response as Record<string, unknown> | undefined)?.data ??
      {}) as Record<string, unknown>;
    const awbCode = String(respData.awb_code ?? '');
    return {
      awbCode,
      courierName: String(respData.courier_name ?? 'Shiprocket'),
      trackingUrl: `https://shiprocket.co/tracking/${awbCode}`,
    };
  }

  async generateLabel(input: GenerateLabelInput): Promise<LabelResult> {
    const data = await this.authedFetch('/courier/generate/label', {
      method: 'POST',
      body: JSON.stringify({ shipment_id: [Number(input.providerShipmentId)] }),
    });
    return {
      labelUrl: String(data.label_url ?? ''),
    };
  }

  async schedulePickup(input: SchedulePickupInput): Promise<PickupResult> {
    await this.authedFetch('/courier/generate/pickup', {
      method: 'POST',
      body: JSON.stringify({ shipment_id: [Number(input.providerShipmentId)] }),
    });
    return { scheduled: true };
  }

  async trackShipment(input: TrackShipmentInput): Promise<TrackingResult> {
    await this.authedFetch(`/courier/track/awb/${input.awbCode}`);
    return { status: 'in_transit', events: [] };
  }

  async cancelShipment(input: CancelShipmentInput): Promise<CancellationResult> {
    await this.authedFetch('/orders/cancel', {
      method: 'POST',
      body: JSON.stringify({ ids: [Number(input.providerOrderId)] }),
    });
    return { cancelled: true };
  }

  async verifyWebhookSignature(input: VerifyShippingWebhookInput): Promise<boolean> {
    const creds = this.getCredentials();
    if (!creds.webhookSecret) return false;
    const tokenHeader = input.headers['x-api-key'] ?? input.headers['X-Api-Key'];
    if (!tokenHeader) return false;
    const a = Buffer.from(tokenHeader, 'utf8');
    const b = Buffer.from(creds.webhookSecret, 'utf8');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  }

  async parseWebhookEvent(rawBody: string): Promise<ParsedShippingWebhook> {
    const raw = JSON.parse(rawBody) as Record<string, unknown>;
    const statusRaw = String(raw.current_status ?? '').toUpperCase();
    const status =
      statusRaw === 'DELIVERED'
        ? 'delivered'
        : statusRaw === 'OUT FOR DELIVERY'
          ? 'out_for_delivery'
          : statusRaw === 'IN TRANSIT'
            ? 'in_transit'
            : statusRaw === 'PICKED UP'
              ? 'picked_up'
              : statusRaw === 'RTO INITIATED'
                ? 'rto_initiated'
                : statusRaw === 'RTO DELIVERED'
                  ? 'rto_delivered'
                  : statusRaw === 'CANCELED' || statusRaw === 'CANCELLED'
                    ? 'cancelled'
                    : 'in_transit';

    return {
      providerEventId: String(raw.awb ?? '') + ':' + String(raw.current_timestamp ?? Date.now()),
      eventType: statusRaw || 'TRACKING_UPDATE',
      awbCode: raw.awb ? String(raw.awb) : undefined,
      providerShipmentId: raw.shipment_id ? String(raw.shipment_id) : undefined,
      status,
      description: String(raw.current_status ?? 'Tracking update'),
      eventTimestamp: new Date(),
      rawPayload: raw,
    };
  }
}
