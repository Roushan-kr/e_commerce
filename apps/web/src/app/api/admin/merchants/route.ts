import { handleApiError, requireApiPlatformOwner } from '@/lib/auth';
import { hashPassword } from '@ecommerce/auth';
import { RESERVED_SUBDOMAINS, getEnv } from '@ecommerce/config';
import {
  desc,
  eq,
  getDb,
  merchantDomains,
  merchantUsers,
  merchants,
  users,
} from '@ecommerce/db';
import { normalizeHostname } from '@ecommerce/tenancy';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const createMerchantSchema = z.object({
  storeName: z.string().trim().min(2).max(100),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/, 'Slug must be 3-50 lowercase alphanumeric/hyphen chars'),
  ownerName: z.string().trim().min(2).max(100),
  ownerEmail: z.string().trim().toLowerCase().email(),
  initialPassword: z.string().min(8).max(128),
  contactEmail: z.string().trim().toLowerCase().email().optional().or(z.literal('')),
  contactPhone: z.string().trim().max(20).optional().or(z.literal('')),
  commissionBps: z.coerce.number().int().min(0).max(5000).default(1000),
});

export async function GET() {
  try {
    await requireApiPlatformOwner();
    const db = getDb();

    const rows = await db
      .select({
        id: merchants.id,
        name: merchants.name,
        slug: merchants.slug,
        status: merchants.status,
        commissionBps: merchants.commissionBps,
        contactEmail: merchants.contactEmail,
        createdAt: merchants.createdAt,
      })
      .from(merchants)
      .orderBy(desc(merchants.createdAt));

    return NextResponse.json({ merchants: rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireApiPlatformOwner();
    const body = await request.json().catch(() => null);
    const parsed = createMerchantSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid input',
        },
        { status: 400 },
      );
    }

    const data = parsed.data;
    if (RESERVED_SUBDOMAINS.has(data.slug)) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: `Subdomain "${data.slug}" is reserved` },
        { status: 400 },
      );
    }

    const env = getEnv();
    const rootHostname = normalizeHostname(env.ROOT_DOMAIN);
    const storeHostname = `${data.slug}.${rootHostname}`;
    const db = getDb();

    // Check uniqueness before transaction for clean error messages
    const [existingSlug] = await db
      .select({ id: merchants.id })
      .from(merchants)
      .where(eq(merchants.slug, data.slug))
      .limit(1);

    if (existingSlug) {
      return NextResponse.json(
        { error: 'CONFLICT', message: 'A merchant with this slug already exists' },
        { status: 409 },
      );
    }

    const [existingDomain] = await db
      .select({ id: merchantDomains.id })
      .from(merchantDomains)
      .where(eq(merchantDomains.hostname, storeHostname))
      .limit(1);

    if (existingDomain) {
      return NextResponse.json(
        { error: 'CONFLICT', message: 'This store domain is already in use' },
        { status: 409 },
      );
    }

    const [existingUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, data.ownerEmail))
      .limit(1);

    if (existingUser) {
      return NextResponse.json(
        { error: 'CONFLICT', message: 'A user with this owner email already exists' },
        { status: 409 },
      );
    }

    const passwordHash = hashPassword(data.initialPassword);

    const created = await db.transaction(async (tx) => {
      const [merchant] = await tx
        .insert(merchants)
        .values({
          name: data.storeName,
          slug: data.slug,
          // New merchants default to pending (UNDER_REVIEW) until approved by platform owner
          status: 'UNDER_REVIEW',
          commissionBps: data.commissionBps,
          contactEmail: data.contactEmail || data.ownerEmail,
          contactPhone: data.contactPhone || null,
        })
        .returning();

      if (!merchant) throw new Error('Failed to create merchant');

      const [domain] = await tx
        .insert(merchantDomains)
        .values({
          merchantId: merchant.id,
          hostname: storeHostname,
          isPrimary: true,
          isVerified: true,
        })
        .returning();

      const [owner] = await tx
        .insert(users)
        .values({
          email: data.ownerEmail,
          name: data.ownerName,
          passwordHash,
          platformRole: 'NONE',
          isActive: true,
        })
        .returning();

      if (!owner) throw new Error('Failed to create merchant owner user');

      await tx.insert(merchantUsers).values({
        merchantId: merchant.id,
        userId: owner.id,
        role: 'MERCHANT_OWNER',
      });

      return { merchant, domain };
    });

    return NextResponse.json(
      {
        merchant: {
          id: created.merchant.id,
          name: created.merchant.name,
          slug: created.merchant.slug,
          status: created.merchant.status,
          commissionBps: created.merchant.commissionBps,
          storeUrl: `${env.DEFAULT_STORE_PROTOCOL}://${data.slug}.${env.ROOT_DOMAIN}`,
        },
      },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
