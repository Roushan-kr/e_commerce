import { getEnv } from '@ecommerce/config';
import {
  type Database,
  and,
  eq,
  merchantOrders,
  merchantPickupAddresses,
  orders,
  shippingRateQuotes,
} from '@ecommerce/db';
import { MockShippingProvider } from './providers/mock';
import { ShiprocketShippingProvider } from './providers/shiprocket';
import { ShippingError, type ShippingProvider } from './types';

const QUOTE_TTL_MINUTES = 15;

export function getConfiguredShippingProvider(): ShippingProvider {
  const env = getEnv();
  if (env.SHIPPING_PROVIDER === 'shiprocket') {
    return new ShiprocketShippingProvider();
  }
  return new MockShippingProvider(env.MOCK_SHIPPING_WEBHOOK_SECRET);
}

export function getShippingProviderByName(name: 'mock' | 'shiprocket'): ShippingProvider {
  if (name === 'shiprocket') {
    return new ShiprocketShippingProvider();
  }
  return new MockShippingProvider(getEnv().MOCK_SHIPPING_WEBHOOK_SECRET);
}

export async function calculateSuborderRates(
  db: Database,
  input: {
    merchantId: string;
    merchantOrderId: string;
    pickupAddressId?: string;
    lengthCm: number;
    breadthCm: number;
    heightCm: number;
    weightGrams: number;
    isCod?: boolean;
    provider?: ShippingProvider;
  },
) {
  if (input.lengthCm <= 0 || input.breadthCm <= 0 || input.heightCm <= 0) {
    throw new ShippingError('VALIDATION_ERROR', 400, 'Package dimensions must be positive');
  }
  if (input.weightGrams <= 0) {
    throw new ShippingError('VALIDATION_ERROR', 400, 'Package weight must be positive');
  }

  const [row] = await db
    .select({ suborder: merchantOrders, order: orders })
    .from(merchantOrders)
    .innerJoin(orders, eq(merchantOrders.orderId, orders.id))
    .where(
      and(
        eq(merchantOrders.id, input.merchantOrderId),
        eq(merchantOrders.merchantId, input.merchantId),
      ),
    )
    .limit(1);

  if (!row) {
    throw new ShippingError('NOT_FOUND', 404, 'Merchant suborder not found');
  }

  const [pickup] = input.pickupAddressId
    ? await db
        .select()
        .from(merchantPickupAddresses)
        .where(
          and(
            eq(merchantPickupAddresses.id, input.pickupAddressId),
            eq(merchantPickupAddresses.merchantId, input.merchantId),
          ),
        )
        .limit(1)
    : await db
        .select()
        .from(merchantPickupAddresses)
        .where(
          and(
            eq(merchantPickupAddresses.merchantId, input.merchantId),
            eq(merchantPickupAddresses.isDefault, true),
          ),
        )
        .limit(1);

  if (!pickup) {
    throw new ShippingError(
      'VALIDATION_ERROR',
      400,
      'No pickup address configured for this merchant',
    );
  }

  const provider = input.provider ?? getConfiguredShippingProvider();
  const rates = await provider.calculateRates({
    pickupPostalCode: pickup.postalCode,
    deliveryPostalCode: row.order.shippingAddress.postalCode,
    lengthCm: input.lengthCm,
    breadthCm: input.breadthCm,
    heightCm: input.heightCm,
    weightGrams: input.weightGrams,
    declaredValuePaise: row.suborder.subtotalPaise,
    isCod: Boolean(input.isCod),
  });

  const expiresAt = new Date(Date.now() + QUOTE_TTL_MINUTES * 60 * 1000);
  const insertedQuotes = await db
    .insert(shippingRateQuotes)
    .values(
      rates.map((r) => ({
        merchantOrderId: row.suborder.id,
        provider: provider.name,
        courierCode: r.courierCode,
        courierName: r.courierName,
        shippingCostPaise: r.shippingCostPaise,
        estimatedDeliveryDays: r.estimatedDeliveryDays,
        currency: 'INR',
        quoteReference: r.quoteReference,
        expiresAt,
      })),
    )
    .returning();

  return {
    pickupAddress: pickup,
    quotes: insertedQuotes,
  };
}
