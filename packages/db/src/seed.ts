import path from 'node:path';
import { argon2id } from '@noble/hashes/argon2';
import { randomBytes } from '@noble/hashes/utils';
import dotenv from 'dotenv';
import { and, eq } from 'drizzle-orm';
import {
  createDb,
  merchantDomains,
  merchantPickupAddresses,
  merchantTaxProfiles,
  merchantUsers,
  merchants,
  platformTaxProfiles,
  products,
  taxClassifications,
  users,
} from './index';

dotenv.config({ path: path.resolve(import.meta.dirname, '../../../.env') });

if (process.env.NODE_ENV === 'production') {
  throw new Error('Development seed script must never run in production.');
}

const ROOT_HOSTNAME = (process.env.ROOT_DOMAIN ?? 'localhost:3000').split(':')[0]!.toLowerCase();

function hashDevPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = argon2id(password, salt, { t: 2, m: 19456, p: 1, dkLen: 32 });
  return `$argon2id$v=19$m=19456,t=2,p=1$${Buffer.from(salt).toString('base64')}$${Buffer.from(hash).toString('base64')}`;
}

async function upsertUser(
  db: ReturnType<typeof createDb>,
  input: {
    email: string;
    name: string;
    password: string;
    platformRole: 'PLATFORM_OWNER' | 'CUSTOMER' | 'NONE';
  },
) {
  const existing = await db.select().from(users).where(eq(users.email, input.email)).limit(1);
  if (existing[0]) {
    return existing[0];
  }
  const [inserted] = await db
    .insert(users)
    .values({
      email: input.email,
      name: input.name,
      passwordHash: hashDevPassword(input.password),
      platformRole: input.platformRole,
      isActive: true,
    })
    .returning();
  if (!inserted) {
    throw new Error(`Failed to insert user ${input.email}`);
  }
  return inserted;
}

async function upsertMerchantWithDomainAndProducts(
  db: ReturnType<typeof createDb>,
  input: {
    name: string;
    slug: string;
    status: 'APPROVED' | 'UNDER_REVIEW';
    commissionBps: number;
    brandPrimaryColor: string;
    contactEmail: string;
    isVerifiedDomain: boolean;
    pickupAddress?: {
      contactName: string;
      contactPhone: string;
      addressLine1: string;
      city: string;
      state: string;
      postalCode: string;
    };
    owner?: { email: string; name: string; password: string };
    items: Array<{
      title: string;
      slug: string;
      sku: string;
      description: string;
      pricePaise: number;
      stockQuantity: number;
    }>;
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
        contactEmail: input.contactEmail,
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

  if (input.pickupAddress) {
    const existingAddr = await db
      .select()
      .from(merchantPickupAddresses)
      .where(eq(merchantPickupAddresses.merchantId, merchantId))
      .limit(1);

    if (existingAddr.length === 0) {
      await db.insert(merchantPickupAddresses).values({
        merchantId,
        contactName: input.pickupAddress.contactName,
        contactPhone: input.pickupAddress.contactPhone,
        addressLine1: input.pickupAddress.addressLine1,
        city: input.pickupAddress.city,
        state: input.pickupAddress.state,
        postalCode: input.pickupAddress.postalCode,
        countryCode: 'IN',
        isDefault: true,
      });
    }
  }

  if (input.owner) {
    const ownerUser = await upsertUser(db, {
      email: input.owner.email,
      name: input.owner.name,
      password: input.owner.password,
      platformRole: 'NONE',
    });

    await db
      .insert(merchantUsers)
      .values({
        merchantId,
        userId: ownerUser.id,
        role: 'MERCHANT_OWNER',
      })
      .onConflictDoNothing({ target: [merchantUsers.merchantId, merchantUsers.userId] });
  }

  for (const item of input.items) {
    const existingProduct = await db
      .select()
      .from(products)
      .where(and(eq(products.merchantId, merchantId), eq(products.slug, item.slug)))
      .limit(1);

    if (existingProduct[0]) {
      await db
        .update(products)
        .set({
          sku: item.sku,
          stockQuantity: item.stockQuantity,
          status: 'active',
          isActive: true,
        })
        .where(eq(products.id, existingProduct[0].id));
    } else {
      await db.insert(products).values({
        merchantId,
        title: item.title,
        slug: item.slug,
        sku: item.sku,
        description: item.description,
        pricePaise: item.pricePaise,
        stockQuantity: item.stockQuantity,
        status: 'active',
        images: [],
        currency: 'INR',
        isActive: true,
      });
    }
  }
}

async function main() {
  const db = createDb(
    process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:55432/ecommerce_dev',
  );

  console.log('Seeding development users, merchants, and products...');

  await upsertUser(db, {
    email: 'admin@example.com',
    name: 'Platform Owner (Dev)',
    password: 'DevAdmin!12345',
    platformRole: 'PLATFORM_OWNER',
  });

  await upsertUser(db, {
    email: 'customer@example.com',
    name: 'Demo Customer',
    password: 'Customer!12345',
    platformRole: 'CUSTOMER',
  });

  await upsertMerchantWithDomainAndProducts(db, {
    name: 'Merchant One Electronics',
    slug: 'merchant1',
    status: 'APPROVED',
    commissionBps: 1000,
    brandPrimaryColor: '#0f766e',
    contactEmail: 'owner1@merchant1.local',
    isVerifiedDomain: true,
    pickupAddress: {
      contactName: 'Merchant One Warehouse',
      contactPhone: '9800000001',
      addressLine1: 'Plot 12, Electronic City Phase 1',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560100',
    },
    owner: {
      email: 'owner1@merchant1.local',
      name: 'Merchant One Owner',
      password: 'Merchant1!12345',
    },
    items: [
      {
        title: 'Wireless Mechanical Keyboard',
        slug: 'wireless-mechanical-keyboard',
        sku: 'M1-KB-001',
        description: 'Compact 75% mechanical keyboard with hot-swappable switches.',
        pricePaise: 499900,
        stockQuantity: 25,
      },
      {
        title: 'USB-C GaN Charger 65W',
        slug: 'usbc-gan-charger-65w',
        sku: 'M1-CHG-065',
        description: 'Fast dual-port charger for laptops and phones.',
        pricePaise: 249900,
        stockQuantity: 40,
      },
    ],
  });

  await upsertMerchantWithDomainAndProducts(db, {
    name: 'Merchant Two Apparel',
    slug: 'merchant2',
    status: 'APPROVED',
    commissionBps: 1200,
    brandPrimaryColor: '#7c2d12',
    contactEmail: 'owner2@merchant2.local',
    isVerifiedDomain: true,
    pickupAddress: {
      contactName: 'Merchant Two Hub',
      contactPhone: '9800000002',
      addressLine1: 'Unit 5, Lower Parel Industrial Estate',
      city: 'Mumbai',
      state: 'Maharashtra',
      postalCode: '400013',
    },
    owner: {
      email: 'owner2@merchant2.local',
      name: 'Merchant Two Owner',
      password: 'Merchant2!12345',
    },
    items: [
      {
        title: 'Organic Cotton Oversized Tee',
        slug: 'organic-cotton-oversized-tee',
        sku: 'M2-TEE-001',
        description: '240 GSM combed cotton t-shirt.',
        pricePaise: 129900,
        stockQuantity: 50,
      },
      {
        title: 'Linen Summer Shirt',
        slug: 'linen-summer-shirt',
        sku: 'M2-SHIRT-002',
        description: 'Breathable pure linen button-down shirt.',
        pricePaise: 219900,
        stockQuantity: 15,
      },
    ],
  });

  await upsertMerchantWithDomainAndProducts(db, {
    name: 'Merchant Three Home',
    slug: 'merchant3',
    status: 'APPROVED',
    commissionBps: 1500,
    brandPrimaryColor: '#1d4ed8',
    contactEmail: 'owner3@merchant3.local',
    isVerifiedDomain: true,
    pickupAddress: {
      contactName: 'Merchant Three Dispatch',
      contactPhone: '9800000003',
      addressLine1: 'Sector 18, Udyog Vihar',
      city: 'Gurugram',
      state: 'Haryana',
      postalCode: '122015',
    },
    owner: {
      email: 'owner3@merchant3.local',
      name: 'Merchant Three Owner',
      password: 'Merchant3!12345',
    },
    items: [
      {
        title: 'Ceramic Pour-Over Kettle',
        slug: 'ceramic-pour-over-kettle',
        sku: 'M3-KTL-001',
        description: 'Gooseneck kettle for precision coffee brewing.',
        pricePaise: 189900,
        stockQuantity: 30,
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
    contactEmail: 'pending@pendingstore.local',
    isVerifiedDomain: true,
    items: [
      {
        title: 'Unpublished Draft Item',
        slug: 'unpublished-draft-item',
        sku: 'PEND-001',
        description: 'Should never be visible on any storefront.',
        pricePaise: 99900,
        stockQuantity: 10,
      },
    ],
  });

  await seedTaxDefaults(db);

  console.log('Seed completed.');
  process.exit(0);
}

async function seedTaxDefaults(db: ReturnType<typeof createDb>) {
  const [existingPlatform] = await db.select().from(platformTaxProfiles).limit(1);
  if (!existingPlatform) {
    await db.insert(platformTaxProfiles).values({
      legalName: 'Marketplace Commerce Pvt Ltd',
      gstin: '29AABCM1234A1Z5',
      pan: 'AABCM1234A',
      addressLine1: '100 MG Road, Indiranagar',
      city: 'Bengaluru',
      state: 'Karnataka',
      stateCode: '29',
      postalCode: '560038',
      invoicePrefix: 'PLAT-',
      commissionSacCode: '998599',
      commissionGstRateBps: 1800,
      tcsRateBps: 50,
      tdsRateBps: 100,
      tdsThresholdPaise: 50_000_000,
    });
  }

  const classifications = [
    {
      code: 'GST_18',
      name: 'Standard Electronics & General (18%)',
      hsnSacCode: '8517',
      gstRateBps: 1800,
      isExempt: false,
      isZeroRated: false,
      pricingMode: 'exclusive' as const,
    },
    {
      code: 'GST_12',
      name: 'Apparel & Accessories (12%)',
      hsnSacCode: '6203',
      gstRateBps: 1200,
      isExempt: false,
      isZeroRated: false,
      pricingMode: 'exclusive' as const,
    },
    {
      code: 'GST_5',
      name: 'Essential Foods & Books (5%)',
      hsnSacCode: '0902',
      gstRateBps: 500,
      isExempt: false,
      isZeroRated: false,
      pricingMode: 'exclusive' as const,
    },
    {
      code: 'EXEMPT',
      name: 'Exempt Goods (0%)',
      hsnSacCode: '1001',
      gstRateBps: 0,
      isExempt: true,
      isZeroRated: false,
      pricingMode: 'exclusive' as const,
    },
  ];

  for (const cls of classifications) {
    await db
      .insert(taxClassifications)
      .values(cls)
      .onConflictDoNothing({ target: taxClassifications.code });
  }

  const merchantTaxSeeds = [
    {
      slug: 'merchant1',
      legalBusinessName: 'Merchant One Electronics LLP',
      gstin: '29AABCM1111A1Z1',
      pan: 'AABCM1111A',
      addressLine1: '42 Outer Ring Road, Bellandur',
      city: 'Bengaluru',
      state: 'Karnataka',
      stateCode: '29',
      postalCode: '560103',
      invoicePrefix: 'M1-',
    },
    {
      slug: 'merchant2',
      legalBusinessName: 'Merchant Two Apparel Pvt Ltd',
      gstin: '27AABCM2222B1Z2',
      pan: 'AABCM2222B',
      addressLine1: 'Unit 5, Lower Parel Industrial Estate',
      city: 'Mumbai',
      state: 'Maharashtra',
      stateCode: '27',
      postalCode: '400013',
      invoicePrefix: 'M2-',
    },
    {
      slug: 'merchant3',
      legalBusinessName: 'Merchant Three Home Goods Pvt Ltd',
      gstin: '06AABCM3333C1Z3',
      pan: 'AABCM3333C',
      addressLine1: 'Sector 18, Udyog Vihar',
      city: 'Gurugram',
      state: 'Haryana',
      stateCode: '06',
      postalCode: '122015',
      invoicePrefix: 'M3-',
    },
  ];

  for (const seed of merchantTaxSeeds) {
    const [m] = await db
      .select({ id: merchants.id })
      .from(merchants)
      .where(eq(merchants.slug, seed.slug))
      .limit(1);
    if (!m) continue;

    await db
      .insert(merchantTaxProfiles)
      .values({
        merchantId: m.id,
        legalBusinessName: seed.legalBusinessName,
        gstin: seed.gstin,
        pan: seed.pan,
        addressLine1: seed.addressLine1,
        city: seed.city,
        state: seed.state,
        stateCode: seed.stateCode,
        postalCode: seed.postalCode,
        registrationType: 'regular',
        gstRegistrationStatus: 'active',
        invoicePrefix: seed.invoicePrefix,
        verificationStatus: 'verified',
      })
      .onConflictDoNothing({ target: merchantTaxProfiles.merchantId });
  }
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
