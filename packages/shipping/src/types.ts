import type { ShipmentStatus, ShippingProviderName } from '@ecommerce/db';

export type ShippingErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'CONFLICT'
  | 'UNSERVICEABLE'
  | 'QUOTE_EXPIRED'
  | 'INVALID_TRANSITION'
  | 'INVALID_SIGNATURE'
  | 'PROVIDER_ERROR';

export class ShippingError extends Error {
  constructor(
    public readonly code: ShippingErrorCode,
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'ShippingError';
  }
}

export interface ShippingProviderCapabilities {
  supportsServiceability: boolean;
  supportsRates: boolean;
  supportsAwb: boolean;
  supportsLabel: boolean;
  supportsPickup: boolean;
  supportsTracking: boolean;
  supportsCancel: boolean;
  supportsWebhooks: boolean;
  supportsCod: boolean;
}

export interface ServiceabilityInput {
  pickupPostalCode: string;
  deliveryPostalCode: string;
  weightGrams: number;
  isCod: boolean;
}

export interface ServiceabilityResult {
  serviceable: boolean;
  reason?: string;
}

export interface ShippingRateInput {
  pickupPostalCode: string;
  deliveryPostalCode: string;
  lengthCm: number;
  breadthCm: number;
  heightCm: number;
  weightGrams: number;
  declaredValuePaise: number;
  isCod: boolean;
}

export interface ShippingRate {
  courierCode: string;
  courierName: string;
  shippingCostPaise: number;
  estimatedDeliveryDays: number;
  quoteReference: string;
}

export interface CreateShipmentInput {
  merchantOrderNumber: string;
  pickup: {
    name: string;
    phone: string;
    addressLine1: string;
    city: string;
    state: string;
    postalCode: string;
    countryCode: string;
  };
  delivery: {
    name: string;
    email: string;
    phone: string;
    addressLine1: string;
    city: string;
    state: string;
    postalCode: string;
    countryCode: string;
  };
  packageDetails: {
    lengthCm: number;
    breadthCm: number;
    heightCm: number;
    weightGrams: number;
    declaredValuePaise: number;
  };
  items: Array<{
    name: string;
    sku: string;
    quantity: number;
    unitPricePaise: number;
  }>;
  courierCode: string;
  isCod: boolean;
  codAmountPaise: number;
}

export interface CreateShipmentResult {
  providerOrderId: string;
  providerShipmentId: string;
  courierName: string;
}

export interface GenerateAwbInput {
  providerShipmentId: string;
  courierCode?: string;
}

export interface AwbResult {
  awbCode: string;
  courierName: string;
  trackingUrl: string;
}

export interface GenerateLabelInput {
  providerShipmentId: string;
}

export interface LabelResult {
  labelUrl: string;
}

export interface SchedulePickupInput {
  providerShipmentId: string;
}

export interface PickupResult {
  scheduled: boolean;
  pickupToken?: string;
}

export interface TrackShipmentInput {
  awbCode: string;
}

export interface TrackingResult {
  status: ShipmentStatus;
  events: Array<{
    providerEventId: string;
    eventType: string;
    status: ShipmentStatus;
    description: string;
    location?: string;
    eventTimestamp: Date;
  }>;
}

export interface CancelShipmentInput {
  providerOrderId: string;
  awbCode?: string | null;
}

export interface CancellationResult {
  cancelled: boolean;
}

export interface VerifyShippingWebhookInput {
  rawBody: string;
  headers: Record<string, string | undefined>;
}

export interface ParsedShippingWebhook {
  providerEventId: string;
  eventType: string;
  awbCode?: string;
  providerShipmentId?: string;
  status: ShipmentStatus;
  description: string;
  location?: string;
  eventTimestamp: Date;
  ndrReasonCode?: string;
  ndrReasonDescription?: string;
  rawPayload: Record<string, unknown>;
}

export interface ShippingProvider {
  readonly name: ShippingProviderName;
  readonly capabilities: ShippingProviderCapabilities;
  checkServiceability(input: ServiceabilityInput): Promise<ServiceabilityResult>;
  calculateRates(input: ShippingRateInput): Promise<ShippingRate[]>;
  createShipment(input: CreateShipmentInput): Promise<CreateShipmentResult>;
  generateAwb(input: GenerateAwbInput): Promise<AwbResult>;
  generateLabel(input: GenerateLabelInput): Promise<LabelResult>;
  schedulePickup(input: SchedulePickupInput): Promise<PickupResult>;
  trackShipment(input: TrackShipmentInput): Promise<TrackingResult>;
  cancelShipment(input: CancelShipmentInput): Promise<CancellationResult>;
  verifyWebhookSignature(input: VerifyShippingWebhookInput): Promise<boolean>;
  parseWebhookEvent(rawBody: string): Promise<ParsedShippingWebhook>;
}

export const ALLOWED_SHIPMENT_TRANSITIONS: Record<ShipmentStatus, ShipmentStatus[]> = {
  pending: ['rate_selected', 'shipment_created', 'cancelled'],
  rate_selected: ['shipment_created', 'cancelled'],
  shipment_created: ['awb_assigned', 'cancelled'],
  awb_assigned: ['pickup_scheduled', 'picked_up', 'cancelled'],
  pickup_scheduled: ['picked_up', 'cancelled'],
  picked_up: ['in_transit', 'cancelled'],
  in_transit: ['out_for_delivery', 'delivery_failed', 'ndr', 'rto_initiated'],
  out_for_delivery: ['delivered', 'delivery_failed', 'ndr', 'rto_initiated'],
  delivered: [],
  delivery_failed: ['out_for_delivery', 'ndr', 'rto_initiated'],
  ndr: ['out_for_delivery', 'rto_initiated'],
  rto_initiated: ['rto_in_transit', 'rto_delivered'],
  rto_in_transit: ['rto_delivered'],
  rto_delivered: [],
  cancelled: [],
};

export function isValidIndianPostalCode(postalCode: string): boolean {
  return /^[1-9][0-9]{5}$/.test(postalCode.trim());
}

/**
 * Volumetric weight in grams using standard L*B*H (cm) / 5000 kg -> * 1000 g = (L*B*H)/5.
 */
export function calculateVolumetricWeightGrams(
  lengthCm: number,
  breadthCm: number,
  heightCm: number,
): number {
  return Math.ceil((lengthCm * breadthCm * heightCm) / 5);
}
