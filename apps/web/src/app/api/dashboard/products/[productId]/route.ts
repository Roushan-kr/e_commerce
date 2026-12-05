import { handleApiError, requireApiMerchant } from '@/lib/auth';
import { and, eq, getDb, ne, or, products } from '@ecommerce/db';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const updateProductSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{1,98}[a-z0-9]$/)
    .optional(),
  sku: z.string().trim().min(2).max(64).optional(),
  description: z.string().trim().max(4000).nullable().optional(),
  pricePaise: z.number().int().min(0).optional(),
  compareAtPricePaise: z.number().int().min(0).nullable().optional(),
  stockQuantity: z.number().int().min(0).optional(),
  status: z.enum(['draft', 'active', 'archived']).optional(),
  images: z.array(z.string().min(1)).max(10).optional(),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ productId: string }> },
) {
  try {
    const { membership } = await requireApiMerchant();
    const { productId } = await context.params;
    const db = getDb();

    const [product] = await db
      .select()
      .from(products)
      .where(and(eq(products.id, productId), eq(products.merchantId, membership.merchantId)))
      .limit(1);

    if (!product) {
      return NextResponse.json({ error: 'NOT_FOUND', message: 'Product not found' }, { status: 404 });
    }

    return NextResponse.json({ product });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ productId: string }> },
) {
  try {
    const { membership } = await requireApiMerchant();
    const { productId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = updateProductSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid update payload',
        },
        { status: 400 },
      );
    }

    const db = getDb();
    const [existing] = await db
      .select()
      .from(products)
      .where(and(eq(products.id, productId), eq(products.merchantId, membership.merchantId)))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: 'NOT_FOUND', message: 'Product not found' }, { status: 404 });
    }

    const data = parsed.data;
    if (data.slug || data.sku) {
      const checks = [];
      if (data.slug) checks.push(eq(products.slug, data.slug));
      if (data.sku) checks.push(eq(products.sku, data.sku));

      const [conflict] = await db
        .select({ id: products.id })
        .from(products)
        .where(
          and(
            eq(products.merchantId, membership.merchantId),
            ne(products.id, productId),
            or(...checks),
          ),
        )
        .limit(1);

      if (conflict) {
        return NextResponse.json(
          { error: 'CONFLICT', message: 'Duplicate slug or SKU in your store' },
          { status: 409 },
        );
      }
    }

    const nextStatus = data.status ?? existing.status;

    const [updated] = await db
      .update(products)
      .set({
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.slug !== undefined ? { slug: data.slug } : {}),
        ...(data.sku !== undefined ? { sku: data.sku } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.pricePaise !== undefined ? { pricePaise: data.pricePaise } : {}),
        ...(data.compareAtPricePaise !== undefined
          ? { compareAtPricePaise: data.compareAtPricePaise }
          : {}),
        ...(data.stockQuantity !== undefined ? { stockQuantity: data.stockQuantity } : {}),
        ...(data.images !== undefined ? { images: data.images } : {}),
        status: nextStatus,
        isActive: nextStatus === 'active',
        updatedAt: new Date(),
      })
      .where(and(eq(products.id, productId), eq(products.merchantId, membership.merchantId)))
      .returning();

    return NextResponse.json({ product: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ productId: string }> },
) {
  try {
    const { membership } = await requireApiMerchant();
    const { productId } = await context.params;
    const db = getDb();

    const [archived] = await db
      .update(products)
      .set({
        status: 'archived',
        isActive: false,
        updatedAt: new Date(),
      })
      .where(and(eq(products.id, productId), eq(products.merchantId, membership.merchantId)))
      .returning();

    if (!archived) {
      return NextResponse.json({ error: 'NOT_FOUND', message: 'Product not found' }, { status: 404 });
    }

    return NextResponse.json({ product: archived });
  } catch (err) {
    return handleApiError(err);
  }
}
