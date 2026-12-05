import {
  type Cart,
  type Database,
  and,
  cartItems,
  carts,
  desc,
  eq,
  merchants,
  products,
} from '@ecommerce/db';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, randomBytes } from '@noble/hashes/utils';
import { CommerceError } from '../errors';

export const GUEST_CART_COOKIE_NAME = 'ec_guest_cart';
const CART_TTL_DAYS = 14;

export interface CartIdentity {
  customerId?: string | null;
  guestTokenHash?: string | null;
}

export interface CartSummaryItem {
  itemId: string;
  productId: string;
  title: string;
  slug: string;
  sku: string | null;
  image: string | null;
  unitPricePaise: number;
  quantity: number;
  lineTotalPaise: number;
  availableStock: number;
  merchantId: string;
  merchantName: string;
  merchantSlug: string;
}

export interface CartMerchantGroup {
  merchantId: string;
  merchantName: string;
  merchantSlug: string;
  subtotalPaise: number;
  items: CartSummaryItem[];
}

export interface CartSummary {
  cartId: string | null;
  currency: string;
  itemCount: number;
  subtotalPaise: number;
  items: CartSummaryItem[];
  merchantGroups: CartMerchantGroup[];
}

export function generateGuestCartToken(): string {
  return Buffer.from(randomBytes(32)).toString('base64url');
}

export function hashGuestCartToken(token: string): string {
  return bytesToHex(sha256(new TextEncoder().encode(token)));
}

async function findCart(db: Database, identity: CartIdentity): Promise<Cart | null> {
  if (identity.customerId) {
    const [row] = await db
      .select()
      .from(carts)
      .where(eq(carts.customerId, identity.customerId))
      .orderBy(desc(carts.updatedAt))
      .limit(1);
    return row ?? null;
  }

  if (identity.guestTokenHash) {
    const [row] = await db
      .select()
      .from(carts)
      .where(eq(carts.guestTokenHash, identity.guestTokenHash))
      .limit(1);
    return row ?? null;
  }

  return null;
}

export async function getOrCreateCart(db: Database, identity: CartIdentity): Promise<Cart> {
  const existing = await findCart(db, identity);
  if (existing) {
    return existing;
  }

  if (!identity.customerId && !identity.guestTokenHash) {
    throw new CommerceError('VALIDATION_ERROR', 400, 'Cart identity is required');
  }

  const expiresAt = new Date(Date.now() + CART_TTL_DAYS * 24 * 60 * 60 * 1000);
  const [created] = await db
    .insert(carts)
    .values({
      customerId: identity.customerId ?? null,
      guestTokenHash: identity.customerId ? null : (identity.guestTokenHash ?? null),
      currency: 'INR',
      expiresAt,
    })
    .returning();

  if (!created) {
    throw new Error('Failed to create cart');
  }
  return created;
}

export async function getCartSummary(db: Database, identity: CartIdentity): Promise<CartSummary> {
  const cart = await findCart(db, identity);
  if (!cart) {
    return {
      cartId: null,
      currency: 'INR',
      itemCount: 0,
      subtotalPaise: 0,
      items: [],
      merchantGroups: [],
    };
  }

  const rows = await db
    .select({
      item: cartItems,
      product: products,
      merchant: merchants,
    })
    .from(cartItems)
    .innerJoin(products, eq(cartItems.productId, products.id))
    .innerJoin(merchants, eq(products.merchantId, merchants.id))
    .where(eq(cartItems.cartId, cart.id));

  const items: CartSummaryItem[] = [];
  const groupMap = new Map<string, CartMerchantGroup>();
  let itemCount = 0;
  let subtotalPaise = 0;

  for (const row of rows) {
    if (row.product.status !== 'active' || row.merchant.status !== 'APPROVED') {
      continue;
    }
    const availableStock = Math.max(0, row.product.stockQuantity - row.product.reservedQuantity);
    const lineTotalPaise = row.product.pricePaise * row.item.quantity;
    itemCount += row.item.quantity;
    subtotalPaise += lineTotalPaise;

    const item: CartSummaryItem = {
      itemId: row.item.id,
      productId: row.product.id,
      title: row.product.title,
      slug: row.product.slug,
      sku: row.product.sku,
      image: row.product.images[0] ?? null,
      unitPricePaise: row.product.pricePaise,
      quantity: row.item.quantity,
      lineTotalPaise,
      availableStock,
      merchantId: row.merchant.id,
      merchantName: row.merchant.name,
      merchantSlug: row.merchant.slug,
    };
    items.push(item);

    const existingGroup = groupMap.get(row.merchant.id);
    if (existingGroup) {
      existingGroup.subtotalPaise += lineTotalPaise;
      existingGroup.items.push(item);
    } else {
      groupMap.set(row.merchant.id, {
        merchantId: row.merchant.id,
        merchantName: row.merchant.name,
        merchantSlug: row.merchant.slug,
        subtotalPaise: lineTotalPaise,
        items: [item],
      });
    }
  }

  return {
    cartId: cart.id,
    currency: cart.currency,
    itemCount,
    subtotalPaise,
    items,
    merchantGroups: Array.from(groupMap.values()),
  };
}

export async function addCartItem(
  db: Database,
  identity: CartIdentity,
  productId: string,
  quantity: number,
): Promise<CartSummary> {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new CommerceError('VALIDATION_ERROR', 400, 'Quantity must be a positive integer');
  }

  const [productRow] = await db
    .select({ product: products, merchant: merchants })
    .from(products)
    .innerJoin(merchants, eq(products.merchantId, merchants.id))
    .where(eq(products.id, productId))
    .limit(1);

  if (!productRow) {
    throw new CommerceError('NOT_FOUND', 404, 'Product not found');
  }

  if (productRow.product.status !== 'active' || productRow.merchant.status !== 'APPROVED') {
    throw new CommerceError('VALIDATION_ERROR', 400, 'Product is not available for purchase');
  }

  const availableStock = productRow.product.stockQuantity - productRow.product.reservedQuantity;
  const cart = await getOrCreateCart(db, identity);

  const [existingItem] = await db
    .select()
    .from(cartItems)
    .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.productId, productId)))
    .limit(1);

  const nextQuantity = (existingItem?.quantity ?? 0) + quantity;
  if (nextQuantity > availableStock) {
    throw new CommerceError(
      'INSUFFICIENT_STOCK',
      409,
      `Only ${Math.max(0, availableStock)} units available in stock`,
    );
  }

  if (existingItem) {
    await db
      .update(cartItems)
      .set({ quantity: nextQuantity, updatedAt: new Date() })
      .where(eq(cartItems.id, existingItem.id));
  } else {
    await db.insert(cartItems).values({
      cartId: cart.id,
      productId,
      quantity: nextQuantity,
    });
  }

  await db.update(carts).set({ updatedAt: new Date() }).where(eq(carts.id, cart.id));
  return getCartSummary(db, identity);
}

export async function updateCartItemQuantity(
  db: Database,
  identity: CartIdentity,
  itemId: string,
  quantity: number,
): Promise<CartSummary> {
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new CommerceError('VALIDATION_ERROR', 400, 'Quantity must be a non-negative integer');
  }

  const cart = await findCart(db, identity);
  if (!cart) {
    throw new CommerceError('NOT_FOUND', 404, 'Cart not found');
  }

  const [row] = await db
    .select({ item: cartItems, product: products, merchant: merchants })
    .from(cartItems)
    .innerJoin(products, eq(cartItems.productId, products.id))
    .innerJoin(merchants, eq(products.merchantId, merchants.id))
    .where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cart.id)))
    .limit(1);

  if (!row) {
    throw new CommerceError('NOT_FOUND', 404, 'Cart item not found');
  }

  if (quantity === 0) {
    await db.delete(cartItems).where(eq(cartItems.id, itemId));
    return getCartSummary(db, identity);
  }

  if (row.product.status !== 'active' || row.merchant.status !== 'APPROVED') {
    throw new CommerceError('VALIDATION_ERROR', 400, 'Product is no longer available');
  }

  const availableStock = row.product.stockQuantity - row.product.reservedQuantity;
  if (quantity > availableStock) {
    throw new CommerceError(
      'INSUFFICIENT_STOCK',
      409,
      `Only ${Math.max(0, availableStock)} units available in stock`,
    );
  }

  await db
    .update(cartItems)
    .set({ quantity, updatedAt: new Date() })
    .where(eq(cartItems.id, itemId));

  return getCartSummary(db, identity);
}

export async function removeCartItem(
  db: Database,
  identity: CartIdentity,
  itemId: string,
): Promise<CartSummary> {
  const cart = await findCart(db, identity);
  if (!cart) {
    throw new CommerceError('NOT_FOUND', 404, 'Cart not found');
  }

  await db
    .delete(cartItems)
    .where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cart.id)));

  return getCartSummary(db, identity);
}

export async function clearCart(db: Database, identity: CartIdentity): Promise<void> {
  const cart = await findCart(db, identity);
  if (!cart) return;
  await db.delete(cartItems).where(eq(cartItems.cartId, cart.id));
}

/**
 * Merges a guest cart into an authenticated customer's cart after login.
 */
export async function mergeGuestCartIntoCustomerCart(
  db: Database,
  guestTokenHash: string,
  customerId: string,
): Promise<void> {
  const guestCart = await findCart(db, { guestTokenHash });
  if (!guestCart) return;

  await db.transaction(async (tx) => {
    const guestItems = await tx
      .select({ item: cartItems, product: products })
      .from(cartItems)
      .innerJoin(products, eq(cartItems.productId, products.id))
      .where(eq(cartItems.cartId, guestCart.id));

    if (guestItems.length > 0) {
      let [customerCart] = await tx
        .select()
        .from(carts)
        .where(eq(carts.customerId, customerId))
        .limit(1);

      if (!customerCart) {
        const [created] = await tx
          .insert(carts)
          .values({
            customerId,
            currency: 'INR',
            expiresAt: new Date(Date.now() + CART_TTL_DAYS * 24 * 60 * 60 * 1000),
          })
          .returning();
        customerCart = created;
      }

      if (customerCart) {
        for (const { item, product } of guestItems) {
          const availableStock = Math.max(0, product.stockQuantity - product.reservedQuantity);
          if (availableStock <= 0 || product.status !== 'active') continue;

          const [existing] = await tx
            .select()
            .from(cartItems)
            .where(and(eq(cartItems.cartId, customerCart.id), eq(cartItems.productId, item.productId)))
            .limit(1);

          const mergedQty = Math.min(availableStock, (existing?.quantity ?? 0) + item.quantity);
          if (mergedQty <= 0) continue;

          if (existing) {
            await tx
              .update(cartItems)
              .set({ quantity: mergedQty, updatedAt: new Date() })
              .where(eq(cartItems.id, existing.id));
          } else {
            await tx.insert(cartItems).values({
              cartId: customerCart.id,
              productId: item.productId,
              quantity: mergedQty,
            });
          }
        }
      }
    }

    await tx.delete(carts).where(eq(carts.id, guestCart.id));
  });
}
