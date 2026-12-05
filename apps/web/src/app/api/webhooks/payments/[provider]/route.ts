import { handleApiError } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { processPaymentWebhook } from '@ecommerce/payments';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ provider: string }> },
) {
  try {
    const { provider } = await context.params;
    if (provider !== 'mock' && provider !== 'cashfree') {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Unsupported payment provider' },
        { status: 400 },
      );
    }

    const rawBody = await request.text();
    const headers: Record<string, string | undefined> = {};
    request.headers.forEach((value, key) => {
      headers[key] = value;
    });

    const result = await processPaymentWebhook(getDb(), {
      providerName: provider,
      rawBody,
      headers,
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
