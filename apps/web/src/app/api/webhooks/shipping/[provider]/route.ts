import { handleApiError } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { processShippingWebhook } from '@ecommerce/shipping';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ provider: string }> },
) {
  try {
    const { provider } = await context.params;
    if (provider !== 'mock' && provider !== 'shiprocket') {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Unsupported shipping provider' },
        { status: 400 },
      );
    }

    const rawBody = await request.text();
    const headers: Record<string, string | undefined> = {};
    request.headers.forEach((value, key) => {
      headers[key] = value;
    });

    const result = await processShippingWebhook(getDb(), {
      providerName: provider,
      rawBody,
      headers,
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
