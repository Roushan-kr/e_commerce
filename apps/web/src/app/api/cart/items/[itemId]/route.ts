import { getServerCartIdentity, handleApiError } from '@/lib/auth';
import { removeCartItem, updateCartItemQuantity } from '@ecommerce/commerce';
import { getDb } from '@ecommerce/db';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const updateQtySchema = z.object({
  quantity: z.coerce.number().int().min(0).max(100),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ itemId: string }> },
) {
  try {
    const { itemId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = updateQtySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Valid quantity is required' },
        { status: 400 },
      );
    }

    const identity = await getServerCartIdentity();
    const summary = await updateCartItemQuantity(
      getDb(),
      identity,
      itemId,
      parsed.data.quantity,
    );
    return NextResponse.json({ cart: summary });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ itemId: string }> },
) {
  try {
    const { itemId } = await context.params;
    const identity = await getServerCartIdentity();
    const summary = await removeCartItem(getDb(), identity, itemId);
    return NextResponse.json({ cart: summary });
  } catch (err) {
    return handleApiError(err);
  }
}
