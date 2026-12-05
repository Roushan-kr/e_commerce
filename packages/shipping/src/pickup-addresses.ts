import { type Database, and, desc, eq, merchantPickupAddresses } from '@ecommerce/db';
import { ShippingError, isValidIndianPostalCode } from './types';

export interface CreatePickupAddressInput {
  contactName: string;
  contactPhone: string;
  addressLine1: string;
  addressLine2?: string | null;
  city: string;
  state: string;
  postalCode: string;
  countryCode?: string;
  isDefault?: boolean;
}

export async function listMerchantPickupAddresses(db: Database, merchantId: string) {
  return db
    .select()
    .from(merchantPickupAddresses)
    .where(eq(merchantPickupAddresses.merchantId, merchantId))
    .orderBy(desc(merchantPickupAddresses.isDefault), desc(merchantPickupAddresses.createdAt));
}

export async function createMerchantPickupAddress(
  db: Database,
  merchantId: string,
  input: CreatePickupAddressInput,
) {
  if (!isValidIndianPostalCode(input.postalCode)) {
    throw new ShippingError('VALIDATION_ERROR', 400, 'Valid 6-digit Indian postal code required');
  }

  return db.transaction(async (tx) => {
    const existing = await tx
      .select({ id: merchantPickupAddresses.id })
      .from(merchantPickupAddresses)
      .where(eq(merchantPickupAddresses.merchantId, merchantId))
      .limit(1);

    const makeDefault = Boolean(input.isDefault) || existing.length === 0;
    if (makeDefault) {
      await tx
        .update(merchantPickupAddresses)
        .set({ isDefault: false, updatedAt: new Date() })
        .where(eq(merchantPickupAddresses.merchantId, merchantId));
    }

    const [created] = await tx
      .insert(merchantPickupAddresses)
      .values({
        merchantId,
        contactName: input.contactName,
        contactPhone: input.contactPhone,
        addressLine1: input.addressLine1,
        addressLine2: input.addressLine2 ?? null,
        city: input.city,
        state: input.state,
        postalCode: input.postalCode.trim(),
        countryCode: input.countryCode ?? 'IN',
        isDefault: makeDefault,
      })
      .returning();

    if (!created) throw new Error('Failed to create pickup address');
    return created;
  });
}

export async function setDefaultPickupAddress(
  db: Database,
  merchantId: string,
  addressId: string,
) {
  return db.transaction(async (tx) => {
    const [target] = await tx
      .select()
      .from(merchantPickupAddresses)
      .where(
        and(
          eq(merchantPickupAddresses.id, addressId),
          eq(merchantPickupAddresses.merchantId, merchantId),
        ),
      )
      .limit(1);

    if (!target) {
      throw new ShippingError('NOT_FOUND', 404, 'Pickup address not found');
    }

    await tx
      .update(merchantPickupAddresses)
      .set({ isDefault: false, updatedAt: new Date() })
      .where(eq(merchantPickupAddresses.merchantId, merchantId));

    const [updated] = await tx
      .update(merchantPickupAddresses)
      .set({ isDefault: true, updatedAt: new Date() })
      .where(eq(merchantPickupAddresses.id, addressId))
      .returning();

    return updated ?? target;
  });
}

export async function deletePickupAddress(
  db: Database,
  merchantId: string,
  addressId: string,
) {
  const [deleted] = await db
    .delete(merchantPickupAddresses)
    .where(
      and(
        eq(merchantPickupAddresses.id, addressId),
        eq(merchantPickupAddresses.merchantId, merchantId),
      ),
    )
    .returning();

  if (!deleted) {
    throw new ShippingError('NOT_FOUND', 404, 'Pickup address not found');
  }
  return deleted;
}
