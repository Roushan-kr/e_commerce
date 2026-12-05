import { randomUUID } from 'node:crypto';
import { handleApiError, requireApiMerchant } from '@/lib/auth';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import { getMerchantShipmentDetail, recordShipmentTrackingEvent } from '@ecommerce/shipping';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const simulateSchema = z.object({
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
  ]),
  description: z.string().min(1).default('Simulated tracking event'),
  location: z.string().optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ shipmentId: string }> },
) {
  try {
    const env = getEnv();
    if (env.NODE_ENV === 'production') {
      return NextResponse.json(
        { error: 'FORBIDDEN', message: 'Mock event simulation is disabled in production' },
        { status: 403 },
      );
    }

    const { membership } = await requireApiMerchant();
    const { shipmentId } = await context.params;
    const db = getDb();

    // Enforce merchant ownership before simulating
    await getMerchantShipmentDetail(db, membership.merchantId, shipmentId);

    const body = await request.json().catch(() => null);
    const parsed = simulateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Invalid tracking simulation payload' },
        { status: 400 },
      );
    }

    const res = await recordShipmentTrackingEvent(db, {
      shipmentId,
      providerEventId: `sim_${randomUUID()}`,
      eventType: parsed.data.status.toUpperCase(),
      status: parsed.data.status,
      description: parsed.data.description,
      location: parsed.data.location,
    });

    return NextResponse.json(res);
  } catch (err) {
    return handleApiError(err);
  }
}
