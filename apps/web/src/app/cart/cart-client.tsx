'use client';

import { formatInrFromPaise } from '@/lib/money';
import type { CartSummary } from '@ecommerce/commerce';
import Link from 'next/link';
import { useState } from 'react';

export function CartClient({ initialCart }: { initialCart: CartSummary }) {
  const [cart, setCart] = useState<CartSummary>(initialCart);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function updateQty(itemId: string, quantity: number) {
    setBusyId(itemId);
    setError(null);
    const res = await fetch(`/api/cart/items/${itemId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quantity }),
    });
    const data = await res.json().catch(() => ({}));
    setBusyId(null);
    if (!res.ok) {
      setError(data.message ?? 'Failed to update quantity');
      return;
    }
    setCart(data.cart);
  }

  async function removeItem(itemId: string) {
    setBusyId(itemId);
    setError(null);
    const res = await fetch(`/api/cart/items/${itemId}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    setBusyId(null);
    if (res.ok) setCart(data.cart);
  }

  async function clearAll() {
    setBusyId('all');
    const res = await fetch('/api/cart', { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    setBusyId(null);
    if (res.ok) setCart(data.cart);
  }

  if (cart.items.length === 0) {
    return (
      <div className="rounded-xl border border-neutral-200 bg-white p-10 text-center">
        <p className="text-neutral-600">Your cart is empty.</p>
        <Link
          href="/"
          className="mt-4 inline-block rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
        >
          Continue Shopping
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {cart.merchantGroups.map((group) => (
        <section
          key={group.merchantId}
          className="rounded-xl border border-neutral-200 bg-white p-6"
        >
          <div className="mb-4 flex items-center justify-between border-b border-neutral-200 pb-3">
            <h2 className="font-semibold">{group.merchantName}</h2>
            <span className="text-sm text-neutral-600">
              Merchant Subtotal: {formatInrFromPaise(group.subtotalPaise)}
            </span>
          </div>

          <div className="divide-y divide-neutral-200">
            {group.items.map((item) => (
              <div
                key={item.itemId}
                className="flex flex-wrap items-center justify-between gap-4 py-4"
              >
                <div>
                  <Link
                    href={`/products/${item.slug}`}
                    className="font-medium hover:underline"
                  >
                    {item.title}
                  </Link>
                  <p className="text-sm text-neutral-500">
                    {formatInrFromPaise(item.unitPricePaise)} each · Stock: {item.availableStock}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={busyId === item.itemId}
                    onClick={() => updateQty(item.itemId, item.quantity - 1)}
                    className="rounded border border-neutral-300 px-2.5 py-1 text-sm hover:bg-neutral-100"
                  >
                    −
                  </button>
                  <span className="w-6 text-center text-sm font-medium">{item.quantity}</span>
                  <button
                    type="button"
                    disabled={busyId === item.itemId}
                    onClick={() => updateQty(item.itemId, item.quantity + 1)}
                    className="rounded border border-neutral-300 px-2.5 py-1 text-sm hover:bg-neutral-100"
                  >
                    +
                  </button>
                  <span className="w-24 text-right font-semibold">
                    {formatInrFromPaise(item.lineTotalPaise)}
                  </span>
                  <button
                    type="button"
                    disabled={busyId === item.itemId}
                    onClick={() => removeItem(item.itemId)}
                    className="text-xs text-red-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-neutral-200 bg-white p-6">
        <div>
          <p className="text-sm text-neutral-600">
            {cart.itemCount} item{cart.itemCount === 1 ? '' : 's'} across{' '}
            {cart.merchantGroups.length} merchant{cart.merchantGroups.length === 1 ? '' : 's'}
          </p>
          <p className="text-xl font-bold">Total: {formatInrFromPaise(cart.subtotalPaise)}</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={busyId === 'all'}
            onClick={clearAll}
            className="rounded-lg border border-neutral-300 px-4 py-2 text-sm hover:bg-neutral-100"
          >
            Clear Cart
          </button>
          <Link
            href="/checkout"
            className="rounded-lg bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-800"
          >
            Proceed to Checkout →
          </Link>
        </div>
      </div>
    </div>
  );
}
