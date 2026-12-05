import { handleApiError, requireApiMerchant } from '@/lib/auth';
import { and, count, desc, eq, getDb, or, products } from '@ecommerce/db';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const createProductSchema = z.object({
  title: z.string().trim().min(2).max(160),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{1,98}[a-z0-9]$/, 'Slug must be 3-100 lowercase alphanumeric/hyphen chars'),
  sku: z.string().trim().min(2).max(64),
  description: z.string().trim().max(4000).optional().default(''),
  pricePaise: z.number().int().min(0, 'Price cannot be negative'),
  compareAtPricePaise: z.number().int().min(0).nullable().optional(),
  stockQuantity: z.number().int().min(0, 'Stock quantity cannot be negative'),
  status: z.enum(['draft', 'active', 'archived']).default('draft'),
  images: z.array(z.string().min(1)).max(10).default([]),
});

export async function GET(request: NextRequest) {
  try {
    const { membership } = await requireApiMerchant();
    const db = getDb();

    const url = new URL(request.url);
    const page = Math.max(1, Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(url.searchParams.get('limit') ?? '10', 10) || 10));
    const offset = (page - 1) * limit;

    const [totalRow] = await db
      .select({ total: count() })
      .from(products)
      .where(eq(products.merchantId, membership.merchantId));

    const rows = await db
      .select()
      .from(products)
      .where(eq(products.merchantId, membership.merchantId))
      .orderBy(desc(products.createdAt))
      .limit(limit)
      .offset(offset);

    const total = Number(totalRow?.total ?? 0);

    return NextResponse.json({
      products: rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { membership } = await requireApiMerchant();
    const body = await request.json().catch(() => null);
    const parsed = createProductSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid product payload',
        },
        { status: 400 },
      );
    }

    const data = parsed.data;
    const db = getDb();

    const [conflict] = await db
      .select({ id: products.id, slug: products.slug, sku: products.sku })
      .from(products)
      .where(
        and(
          eq(products.merchantId, membership.merchantId),
          or(eq(products.slug, data.slug), eq(products.sku, data.sku)),
        ),
      )
      .limit(1);

    if (conflict) {
      const msg =
        conflict.slug === data.slug
          ? 'A product with this slug already exists in your store'
          : 'A product with this SKU already exists in your store';
      return NextResponse.json({ error: 'CONFLICT', message: msg }, { status: 409 });
    }

    const [created] = await db
      .insert(products)
      .values({
        merchantId: membership.merchantId,
        title: data.title,
        slug: data.slug,
        sku: data.sku,
        description: data.description || null,
        pricePaise: data.pricePaise,
        compareAtPricePaise: data.compareAtPricePaise ?? null,
        stockQuantity: data.stockQuantity,
        status: data.status,
        isActive: data.status === 'active',
        images: data.images,
        currency: 'INR',
      })
      .returning();

    return NextResponse.json({ product: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
