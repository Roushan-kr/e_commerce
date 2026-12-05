import path from 'node:path';
import dotenv from 'dotenv';
import { eq } from 'drizzle-orm';
import { createDb, merchantDomains, merchants, products } from './index';

dotenv.config({ path: path.resolve(import.meta.dirname, '../../../.env') });

const ROOT_HOSTNAME = (process.env.ROOT_DOMAIN ?? 'localhost:3000').split(':')[0]!.toLowerCase();

async function upsertMerchantWithDomainAndProducts(
  db: ReturnType<typeof createDb>,
  input: {
    name: string;
    slug: string;
    status: 'APPROVED' | 'UNDER_REVIEW';
    commissionBps: number;
    brandPrimaryColor: string;
    isVerifiedDomain: boolean;
    items: Array<{ title: string; slug: string; description: string; pricePaise: number }>;
  },
) {
  const existing = await db
    .select()
    .from(merchants)
    .where(eq(merchants.slug, input.slug))
    .limit(1);

  let merchantId: string;
  if (existing[0]) {
    merchantId = existing[0].id;
  } else {
    const [inserted] = await db
      .insert(merchants)
      .values({
        name: input.name,
        slug: input.slug,
        status: input.status,
        commissionBps: input.commissionBps,
        brandPrimaryColor: input.brandPrimaryColor,
      })
      .returning();
    if (!inserted) {
      throw new Error(`Failed to insert merchant ${input.slug}`);
    }
    merchantId = inserted.id;
  }

  const hostname = `${input.slug}.${ROOT_HOSTNAME}`;
  await db
    .insert(merchantDomains)
    .values({
      merchantId,
      hostname,
      isPrimary: true,
      isVerified: input.isVerifiedDomain,
    })
    .onConflictDoNothing({ target: merchantDomains.hostname });

  for (const item of input.items) {
    await db
      .insert(products)
      .values({
        merchantId,
        title: item.title,
        slug: item.slug,
        description: item.description,
        pricePaise: item.pricePaise,
        currency: 'INR',
        isActive: true,
      })
      .onConflictDoNothing({ target: [products.merchantId, products.slug] });
  }
}

async function main() {
  const db = createDb(
    process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:55432/ecommerce_dev',
  );

  console.log('Seeding development merchants and products...');

  await upsertMerchantWithDomainAndProducts(db, {
    name: 'Merchant One Electronics',
    slug: 'merchant1',
    status: 'APPROVED',
    commissionBps: 1000,
    brandPrimaryColor: '#0f766e',
    isVerifiedDomain: true,
    items: [
      {
        title: 'Wireless Mechanical Keyboard',
        slug: 'wireless-mechanical-keyboard',
        description: 'Compact 75% mechanical keyboard with hot-swappable switches.',
        pricePaise: 499900,
      },
      {
        title: 'USB-C GaN Charger 65W',
        slug: 'usbc-gan-charger-65w',
        description: 'Fast dual-port charger for laptops and phones.',
        pricePaise: 249900,
      },
    ],
  });

  await upsertMerchantWithDomainAndProducts(db, {
    name: 'Merchant Two Apparel',
    slug: 'merchant2',
    status: 'APPROVED',
    commissionBps: 1200,
    brandPrimaryColor: '#7c2d12',
    isVerifiedDomain: true,
    items: [
      {
        title: 'Organic Cotton Oversized Tee',
        slug: 'organic-cotton-oversized-tee',
        description: '240 GSM combed cotton t-shirt.',
        pricePaise: 129900,
      },
      {
        title: 'Linen Summer Shirt',
        slug: 'linen-summer-shirt',
        description: 'Breathable pure linen button-down shirt.',
        pricePaise: 219900,
      },
    ],
  });

  // Unapproved merchant to verify non-negotiable rule: never publish unapproved stores.
  await upsertMerchantWithDomainAndProducts(db, {
    name: 'Pending Review Store',
    slug: 'pendingstore',
    status: 'UNDER_REVIEW',
    commissionBps: 1000,
    brandPrimaryColor: '#374151',
    isVerifiedDomain: true,
    items: [
      {
        title: 'Unpublished Draft Item',
        slug: 'unpublished-draft-item',
        description: 'Should never be visible on any storefront.',
        pricePaise: 99900,
      },
    ],
  });

  console.log('Seed completed.');
  process.exit(0);
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
