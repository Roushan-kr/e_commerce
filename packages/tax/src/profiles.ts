import {
  type Database,
  eq,
  desc,
  merchantTaxProfiles,
  platformTaxProfiles,
  taxAccessAuditLogs,
  taxClassifications,
  taxConfigAuditLogs,
} from '@ecommerce/db';
import { z } from 'zod';
import { normalizeStateCode } from './place-of-supply';
import { TaxError } from './types';

const gstinRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

export function maskPan(pan: string | null | undefined): string | null {
  if (!pan) return null;
  if (pan.length < 4) return '****';
  return `${pan.slice(0, 2)}${'*'.repeat(pan.length - 4)}${pan.slice(-2)}`;
}

export function maskGstin(gstin: string | null | undefined): string | null {
  if (!gstin) return null;
  if (gstin.length < 6) return '****';
  return `${gstin.slice(0, 2)}${'*'.repeat(gstin.length - 5)}${gstin.slice(-3)}`;
}

export const upsertMerchantTaxProfileSchema = z.object({
  merchantId: z.string().uuid(),
  legalBusinessName: z.string().min(2).max(200),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(gstinRegex, 'Invalid GSTIN format')
    .nullable()
    .optional(),
  pan: z
    .string()
    .trim()
    .toUpperCase()
    .regex(panRegex, 'Invalid PAN format')
    .nullable()
    .optional(),
  addressLine1: z.string().min(3).max(300),
  city: z.string().min(2).max(100),
  state: z.string().min(2).max(100),
  stateCode: z.string().min(2).max(2),
  postalCode: z.string().min(4).max(12),
  registrationType: z.enum(['regular', 'composition', 'unregistered']).default('regular'),
  gstRegistrationStatus: z.enum(['active', 'pending', 'inactive']).default('active'),
  invoicePrefix: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .regex(/^[A-Z0-9-]+$/i, 'Invoice prefix must be alphanumeric/hyphen'),
  verificationStatus: z.enum(['unverified', 'verified', 'rejected']).optional(),
});

export type UpsertMerchantTaxProfileInput = z.infer<typeof upsertMerchantTaxProfileSchema>;

export async function getMerchantTaxProfile(
  db: Database,
  merchantId: string,
  options?: { actorUserId?: string; includeSensitive?: boolean },
) {
  const [profile] = await db
    .select()
    .from(merchantTaxProfiles)
    .where(eq(merchantTaxProfiles.merchantId, merchantId))
    .limit(1);

  if (!profile) return null;

  if (options?.includeSensitive) {
    await db.insert(taxAccessAuditLogs).values({
      actorUserId: options.actorUserId ?? null,
      merchantId,
      action: 'VIEW_SENSITIVE_MERCHANT_TAX_PROFILE',
    });
    return profile;
  }

  return {
    ...profile,
    gstin: maskGstin(profile.gstin),
    pan: maskPan(profile.pan),
  };
}

export async function upsertMerchantTaxProfile(
  db: Database,
  rawInput: UpsertMerchantTaxProfileInput,
  actorUserId: string,
  reason: string,
) {
  const parsed = upsertMerchantTaxProfileSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new TaxError('INVALID_TAX_PROFILE', parsed.error.issues[0]?.message ?? 'Invalid input', 400);
  }
  const input = parsed.data;
  const normalizedStateCode = normalizeStateCode(input.stateCode);

  if (input.gstin && !input.gstin.startsWith(normalizedStateCode)) {
    throw new TaxError(
      'GSTIN_STATE_MISMATCH',
      `GSTIN state prefix (${input.gstin.slice(0, 2)}) must match stateCode (${normalizedStateCode})`,
      400,
    );
  }

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(merchantTaxProfiles)
      .where(eq(merchantTaxProfiles.merchantId, input.merchantId))
      .limit(1);

    if (!existing) {
      const [created] = await tx
        .insert(merchantTaxProfiles)
        .values({
          merchantId: input.merchantId,
          legalBusinessName: input.legalBusinessName,
          gstin: input.gstin ?? null,
          pan: input.pan ?? null,
          addressLine1: input.addressLine1,
          city: input.city,
          state: input.state,
          stateCode: normalizedStateCode,
          postalCode: input.postalCode,
          registrationType: input.registrationType,
          gstRegistrationStatus: input.gstRegistrationStatus,
          invoicePrefix: input.invoicePrefix.toUpperCase(),
          verificationStatus: input.verificationStatus ?? 'unverified',
        })
        .returning();

      if (!created) {
        throw new Error('Failed to create merchant tax profile');
      }

      await tx.insert(taxConfigAuditLogs).values({
        entityType: 'merchant_tax_profile',
        entityId: created.id,
        fieldName: 'created',
        previousValue: null,
        newValue: JSON.stringify({
          registrationType: created.registrationType,
          stateCode: created.stateCode,
          invoicePrefix: created.invoicePrefix,
        }),
        changedByUserId: actorUserId,
        reason,
      });

      return created;
    }

    const [updated] = await tx
      .update(merchantTaxProfiles)
      .set({
        legalBusinessName: input.legalBusinessName,
        gstin: input.gstin !== undefined ? input.gstin : existing.gstin,
        pan: input.pan !== undefined ? input.pan : existing.pan,
        addressLine1: input.addressLine1,
        city: input.city,
        state: input.state,
        stateCode: normalizedStateCode,
        postalCode: input.postalCode,
        registrationType: input.registrationType,
        gstRegistrationStatus: input.gstRegistrationStatus,
        invoicePrefix: input.invoicePrefix.toUpperCase(),
        verificationStatus: input.verificationStatus ?? existing.verificationStatus,
        updatedAt: new Date(),
      })
      .where(eq(merchantTaxProfiles.id, existing.id))
      .returning();

    if (!updated) {
      throw new Error('Failed to update merchant tax profile');
    }

    const auditedFields: Array<[string, string | null, string]> = [];
    if (existing.stateCode !== updated.stateCode) {
      auditedFields.push(['stateCode', existing.stateCode, updated.stateCode]);
    }
    if (existing.registrationType !== updated.registrationType) {
      auditedFields.push(['registrationType', existing.registrationType, updated.registrationType]);
    }
    if (existing.gstRegistrationStatus !== updated.gstRegistrationStatus) {
      auditedFields.push([
        'gstRegistrationStatus',
        existing.gstRegistrationStatus,
        updated.gstRegistrationStatus,
      ]);
    }
    if (existing.verificationStatus !== updated.verificationStatus) {
      auditedFields.push([
        'verificationStatus',
        existing.verificationStatus,
        updated.verificationStatus,
      ]);
    }
    if (existing.invoicePrefix !== updated.invoicePrefix) {
      auditedFields.push(['invoicePrefix', existing.invoicePrefix, updated.invoicePrefix]);
    }
    if (existing.gstin !== updated.gstin) {
      auditedFields.push(['gstin', maskGstin(existing.gstin), maskGstin(updated.gstin) ?? 'null']);
    }
    if (existing.pan !== updated.pan) {
      auditedFields.push(['pan', maskPan(existing.pan), maskPan(updated.pan) ?? 'null']);
    }

    for (const [fieldName, previousValue, newValue] of auditedFields) {
      await tx.insert(taxConfigAuditLogs).values({
        entityType: 'merchant_tax_profile',
        entityId: updated.id,
        fieldName,
        previousValue,
        newValue,
        changedByUserId: actorUserId,
        reason,
      });
    }

    return updated;
  });
}

export const upsertPlatformTaxProfileSchema = z.object({
  legalName: z.string().min(2).max(200),
  gstin: z.string().trim().toUpperCase().regex(gstinRegex, 'Invalid GSTIN format'),
  pan: z.string().trim().toUpperCase().regex(panRegex, 'Invalid PAN format'),
  addressLine1: z.string().min(3).max(300),
  city: z.string().min(2).max(100),
  state: z.string().min(2).max(100),
  stateCode: z.string().min(2).max(2),
  postalCode: z.string().min(4).max(12),
  invoicePrefix: z.string().trim().min(2).max(20).default('PLAT-'),
  commissionSacCode: z.string().trim().min(4).max(12).default('998599'),
  commissionGstRateBps: z.number().int().min(0).max(2800).default(1800),
  tcsRateBps: z.number().int().min(0).max(500).default(50),
  tdsRateBps: z.number().int().min(0).max(1000).default(100),
  tdsThresholdPaise: z.number().int().min(0).default(50_000_000),
});

export type UpsertPlatformTaxProfileInput = z.infer<typeof upsertPlatformTaxProfileSchema>;

export async function getPlatformTaxProfile(db: Database) {
  const [profile] = await db.select().from(platformTaxProfiles).limit(1);
  return profile ?? null;
}

export async function upsertPlatformTaxProfile(
  db: Database,
  rawInput: UpsertPlatformTaxProfileInput,
  actorUserId: string,
  reason: string,
) {
  const parsed = upsertPlatformTaxProfileSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new TaxError(
      'INVALID_PLATFORM_TAX_PROFILE',
      parsed.error.issues[0]?.message ?? 'Invalid platform tax profile',
      400,
    );
  }
  const input = parsed.data;
  const normalizedStateCode = normalizeStateCode(input.stateCode);

  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(platformTaxProfiles).limit(1);
    if (!existing) {
      const [created] = await tx
        .insert(platformTaxProfiles)
        .values({
          ...input,
          stateCode: normalizedStateCode,
          invoicePrefix: input.invoicePrefix.toUpperCase(),
        })
        .returning();

      if (!created) {
        throw new Error('Failed to create platform tax profile');
      }

      await tx.insert(taxConfigAuditLogs).values({
        entityType: 'platform_tax_profile',
        entityId: created.id,
        fieldName: 'created',
        previousValue: null,
        newValue: JSON.stringify({
          stateCode: created.stateCode,
          tcsRateBps: created.tcsRateBps,
          tdsRateBps: created.tdsRateBps,
          commissionGstRateBps: created.commissionGstRateBps,
        }),
        changedByUserId: actorUserId,
        reason,
      });

      return created;
    }

    const [updated] = await tx
      .update(platformTaxProfiles)
      .set({
        ...input,
        stateCode: normalizedStateCode,
        invoicePrefix: input.invoicePrefix.toUpperCase(),
        updatedAt: new Date(),
      })
      .where(eq(platformTaxProfiles.id, existing.id))
      .returning();

    if (!updated) {
      throw new Error('Failed to update platform tax profile');
    }

    const changes: Array<[string, string, string]> = [];
    if (existing.tcsRateBps !== updated.tcsRateBps) {
      changes.push(['tcsRateBps', String(existing.tcsRateBps), String(updated.tcsRateBps)]);
    }
    if (existing.tdsRateBps !== updated.tdsRateBps) {
      changes.push(['tdsRateBps', String(existing.tdsRateBps), String(updated.tdsRateBps)]);
    }
    if (existing.tdsThresholdPaise !== updated.tdsThresholdPaise) {
      changes.push([
        'tdsThresholdPaise',
        String(existing.tdsThresholdPaise),
        String(updated.tdsThresholdPaise),
      ]);
    }
    if (existing.commissionGstRateBps !== updated.commissionGstRateBps) {
      changes.push([
        'commissionGstRateBps',
        String(existing.commissionGstRateBps),
        String(updated.commissionGstRateBps),
      ]);
    }
    for (const [fieldName, previousValue, newValue] of changes) {
      await tx.insert(taxConfigAuditLogs).values({
        entityType: 'platform_tax_profile',
        entityId: updated.id,
        fieldName,
        previousValue,
        newValue,
        changedByUserId: actorUserId,
        reason,
      });
    }

    return updated;
  });
}

export const upsertTaxClassificationSchema = z.object({
  code: z.string().trim().min(2).max(50).toUpperCase(),
  name: z.string().trim().min(2).max(120),
  hsnSacCode: z.string().trim().min(4).max(12),
  gstRateBps: z.number().int().min(0).max(2800),
  isExempt: z.boolean().default(false),
  isZeroRated: z.boolean().default(false),
  pricingMode: z.enum(['exclusive', 'inclusive']).default('exclusive'),
});

export type UpsertTaxClassificationInput = z.infer<typeof upsertTaxClassificationSchema>;

export async function listTaxClassifications(db: Database) {
  return db.select().from(taxClassifications).orderBy(taxClassifications.gstRateBps);
}

export async function upsertTaxClassification(
  db: Database,
  rawInput: UpsertTaxClassificationInput,
  actorUserId: string,
  reason: string,
) {
  const parsed = upsertTaxClassificationSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new TaxError(
      'INVALID_TAX_CLASSIFICATION',
      parsed.error.issues[0]?.message ?? 'Invalid tax classification',
      400,
    );
  }
  const input = parsed.data;

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(taxClassifications)
      .where(eq(taxClassifications.code, input.code))
      .limit(1);

    if (!existing) {
      const [created] = await tx.insert(taxClassifications).values(input).returning();
      if (!created) {
        throw new Error('Failed to create tax classification');
      }
      await tx.insert(taxConfigAuditLogs).values({
        entityType: 'tax_classification',
        entityId: created.id,
        fieldName: 'created',
        previousValue: null,
        newValue: JSON.stringify(created),
        changedByUserId: actorUserId,
        reason,
      });
      return created;
    }

    const [updated] = await tx
      .update(taxClassifications)
      .set({
        name: input.name,
        hsnSacCode: input.hsnSacCode,
        gstRateBps: input.gstRateBps,
        isExempt: input.isExempt,
        isZeroRated: input.isZeroRated,
        pricingMode: input.pricingMode,
        version: existing.version + 1,
        effectiveFrom: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(taxClassifications.id, existing.id))
      .returning();

    if (!updated) {
      throw new Error('Failed to update tax classification');
    }

    await tx.insert(taxConfigAuditLogs).values({
      entityType: 'tax_classification',
      entityId: updated.id,
      fieldName: 'gstRateBps/hsnSacCode',
      previousValue: JSON.stringify({
        gstRateBps: existing.gstRateBps,
        hsnSacCode: existing.hsnSacCode,
        pricingMode: existing.pricingMode,
        version: existing.version,
      }),
      newValue: JSON.stringify({
        gstRateBps: updated.gstRateBps,
        hsnSacCode: updated.hsnSacCode,
        pricingMode: updated.pricingMode,
        version: updated.version,
      }),
      changedByUserId: actorUserId,
      reason,
    });

    return updated;
  });
}

export async function listTaxConfigAuditLogs(db: Database, limit = 50) {
  return db
    .select()
    .from(taxConfigAuditLogs)
    .orderBy(desc(taxConfigAuditLogs.createdAt))
    .limit(limit);
}
