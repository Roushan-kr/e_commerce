import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { getEnv } from '@ecommerce/config';
import { z } from 'zod';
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
  calculateVolumetricWeightGrams,
  isValidIndianPostalCode,
} from '../../types';

const UNSERVICEABLE_PINCODES = new Set(['999999', '111111']);

const mockWebhookSchema = z.object({
  eventId: z.string().min(1),
  eventType: z.string().min(1),
  awbCode: z.string().optional(),
  providerShipmentId: z.string().optional(),
  status: z.enum([
    'picked_up',
    'in_transit',
    'out_for_delivery',
    'delivered',
    'delivery_failed',
    'ndr',
    'rto_initiated',
    'rto_in_transit',
    'rto_delivered',
    'cancelled',
  ]),
  description: z.string().min(1),
  location: z.string().optional(),
  eventTimestamp: z.string().optional(),
  ndrReasonCode: z.string().optional(),
  ndrReasonDescription: z.string().optional(),
});

export function signMockShippingWebhook(rawBody: string, secret?: string): string {
  const key = secret ?? getEnv().MOCK_SHIPPING_WEBHOOK_SECRET;
  return createHmac('sha256', key).update(rawBody).digest('hex');
}

export class MockShippingProvider implements ShippingProvider {
  readonly name = 'mock' as const;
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

  constructor(private readonly webhookSecret?: string) {}

  async checkServiceability(input: ServiceabilityInput): Promise<ServiceabilityResult> {
    if (
      !isValidIndianPostalCode(input.pickupPostalCode) ||
      !isValidIndianPostalCode(input.deliveryPostalCode)
    ) {
      return { serviceable: false, reason: 'Invalid Indian postal code' };
    }
    if (
      UNSERVICEABLE_PINCODES.has(input.deliveryPostalCode) ||
      UNSERVICEABLE_PINCODES.has(input.pickupPostalCode)
    ) {
      return { serviceable: false, reason: 'Route is not serviceable' };
    }
    if (input.weightGrams <= 0 || input.weightGrams > 50_000) {
      return { serviceable: false, reason: 'Weight out of serviceable range (1g - 50kg)' };
    }
    return { serviceable: true };
  }

  async calculateRates(input: ShippingRateInput): Promise<ShippingRate[]> {
    const svc = await this.checkServiceability({
      pickupPostalCode: input.pickupPostalCode,
      deliveryPostalCode: input.deliveryPostalCode,
      weightGrams: input.weightGrams,
      isCod: input.isCod,
    });
    if (!svc.serviceable) {
      throw new ShippingError('UNSERVICEABLE', 400, svc.reason ?? 'Route not serviceable');
    }

    const volGrams = calculateVolumetricWeightGrams(
      input.lengthCm,
      input.breadthCm,
      input.heightCm,
    );
    const billableGrams = Math.max(input.weightGrams, volGrams);
    const slabs500g = Math.max(1, Math.ceil(billableGrams / 500));
    const codSurcharge = input.isCod ? 3500 : 0;

    return [
      {
        courierCode: 'MOCK_SURFACE',
        courierName: 'Mock Surface Logistics',
        shippingCostPaise: 5000 + (slabs500g - 1) * 2000 + codSurcharge,
        estimatedDeliveryDays: 5,
        quoteReference: `mq_surf_${randomUUID().slice(0, 8)}`,
      },
      {
        courierCode: 'MOCK_EXPRESS',
        courierName: 'Mock Express Air',
        shippingCostPaise: 9000 + (slabs500g - 1) * 3500 + codSurcharge,
        estimatedDeliveryDays: 2,
        quoteReference: `mq_exp_${randomUUID().slice(0, 8)}`,
      },
    ];
  }

  async createShipment(input: CreateShipmentInput): Promise<CreateShipmentResult> {
    return {
      providerOrderId: `mock_so_${input.merchantOrderNumber}`,
      providerShipmentId: `mock_shp_${randomUUID().slice(0, 10)}`,
      courierName:
        input.courierCode === 'MOCK_EXPRESS' ? 'Mock Express Air' : 'Mock Surface Logistics',
    };
  }

  async generateAwb(input: GenerateAwbInput): Promise<AwbResult> {
    const awbCode = `MOCKAWB${randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()}`;
    return {
      awbCode,
      courierName:
        input.courierCode === 'MOCK_EXPRESS' ? 'Mock Express Air' : 'Mock Surface Logistics',
      trackingUrl: `https://mock-tracking.local/awb/${awbCode}`,
    };
  }

  async generateLabel(input: GenerateLabelInput): Promise<LabelResult> {
    return {
      labelUrl: `https://mock-labels.local/label/${input.providerShipmentId}.pdf`,
    };
  }

  async schedulePickup(_input: SchedulePickupInput): Promise<PickupResult> {
    return {
      scheduled: true,
      pickupToken: `PKP-${randomUUID().slice(0, 8).toUpperCase()}`,
    };
  }

  async trackShipment(input: TrackShipmentInput): Promise<TrackingResult> {
    return {
      status: 'in_transit',
      events: [
        {
          providerEventId: `trk_${input.awbCode}_1`,
          eventType: 'IN_TRANSIT',
          status: 'in_transit',
          description: 'Shipment in transit at regional hub',
          location: 'Bengaluru Hub',
          eventTimestamp: new Date(),
        },
      ],
    };
  }

  async cancelShipment(_input: CancelShipmentInput): Promise<CancellationResult> {
    return { cancelled: true };
  }

  async verifyWebhookSignature(input: VerifyShippingWebhookInput): Promise<boolean> {
    const signature =
      input.headers['x-mock-shipping-signature'] ?? input.headers['X-Mock-Shipping-Signature'];
    if (!signature) return false;

    const expected = signMockShippingWebhook(input.rawBody, this.webhookSecret);
    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length) return false;
    return timingSafeEqual(sigBuf, expBuf);
  }

  async parseWebhookEvent(rawBody: string): Promise<ParsedShippingWebhook> {
    const raw = JSON.parse(rawBody) as Record<string, unknown>;
    const parsed = mockWebhookSchema.safeParse(raw);
    if (!parsed.success) {
      throw new ShippingError('VALIDATION_ERROR', 400, 'Invalid mock shipping webhook payload');
    }

    return {
      providerEventId: parsed.data.eventId,
      eventType: parsed.data.eventType,
      awbCode: parsed.data.awbCode,
      providerShipmentId: parsed.data.providerShipmentId,
      status: parsed.data.status,
      description: parsed.data.description,
      location: parsed.data.location,
      eventTimestamp: parsed.data.eventTimestamp
        ? new Date(parsed.data.eventTimestamp)
        : new Date(),
      ndrReasonCode: parsed.data.ndrReasonCode,
      ndrReasonDescription: parsed.data.ndrReasonDescription,
      rawPayload: raw,
    };
  }
}
