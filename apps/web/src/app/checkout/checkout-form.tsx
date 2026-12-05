'use client';

import { formatInrFromPaise } from '@/lib/money';
import type { CartSummary } from '@ecommerce/commerce';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';

export function CheckoutForm({
  cart,
  defaultName,
  defaultEmail,
}: {
  cart: CartSummary;
  defaultName?: string;
  defaultEmail?: string;
}) {
  const router = useRouter();
  const idempotencyKey = useMemo(() => crypto.randomUUID(), []);

  const [customerName, setCustomerName] = useState(defaultName ?? '');
  const [customerEmail, setCustomerEmail] = useState(defaultEmail ?? '');
  const [customerPhone, setCustomerPhone] = useState('');
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCodes, setAppliedCodes] = useState<string[]>([]);
  const [discountPaise, setDiscountPaise] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function applyCoupons() {
    setError(null);
    const codes = couponInput
      .split(',')
      .map((c) => c.trim().toUpperCase())
      .filter(Boolean);
    if (codes.length === 0) return;

    const res = await fetch('/api/promotions/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codes }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.message ?? 'Invalid coupon code');
      return;
    }
    setAppliedCodes(codes);
    setDiscountPaise(data.totalDiscountPaise ?? 0);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          customerEmail,
          customerPhone,
          shippingAddress: {
            line1,
            line2: line2 || undefined,
            city,
            state,
            postalCode,
            country: 'IN',
          },
          idempotencyKey,
          couponCodes: appliedCodes.length > 0 ? appliedCodes : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message ?? 'Checkout failed');
        setLoading(false);
        return;
      }

      router.push(`/checkout/success?orderId=${data.order.orderId}`);
      router.refresh();
    } catch {
      setError('Network error during checkout.');
      setLoading(false);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-3">
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-xl border border-neutral-200 bg-white p-6 lg:col-span-2"
      >
        <h2 className="text-lg font-semibold">Contact & Shipping Details</h2>
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-neutral-700">Full Name *</label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-neutral-700">Email *</label>
            <input
              type="email"
              required
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-neutral-700">Phone *</label>
          <input
            type="tel"
            required
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            placeholder="9876543210"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-neutral-700">Address Line 1 *</label>
          <input
            type="text"
            required
            value={line1}
            onChange={(e) => setLine1(e.target.value)}
            className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-neutral-700">Address Line 2</label>
          <input
            type="text"
            value={line2}
            onChange={(e) => setLine2(e.target.value)}
            className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-sm font-medium text-neutral-700">City *</label>
            <input
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-neutral-700">State *</label>
            <input
              type="text"
              required
              value={state}
              onChange={(e) => setState(e.target.value)}
              className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-neutral-700">PIN Code *</label>
            <input
              type="text"
              required
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-neutral-900 px-5 py-3 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
        >
          {loading
            ? 'Placing Order...'
            : `Place Order (${formatInrFromPaise(Math.max(0, cart.subtotalPaise - discountPaise))})`}
        </button>
      </form>

      <aside className="space-y-4 rounded-xl border border-neutral-200 bg-white p-6">
        <h2 className="text-lg font-semibold">Order Summary</h2>
        <div className="space-y-2 border-b border-neutral-200 pb-4">
          <label className="block text-xs font-medium text-neutral-600">
            Coupon Codes (comma-separated)
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value)}
              placeholder="SAVE10, STORE100"
              className="flex-1 rounded-lg border border-neutral-300 px-3 py-1.5 text-sm"
            />
            <button
              type="button"
              onClick={applyCoupons}
              className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-medium hover:bg-neutral-100"
            >
              Apply
            </button>
          </div>
        </div>
        <div className="space-y-4 text-sm">
          {cart.merchantGroups.map((group) => (
            <div key={group.merchantId} className="border-b border-neutral-200 pb-3">
              <p className="font-semibold">{group.merchantName}</p>
              <ul className="mt-2 space-y-1 text-neutral-600">
                {group.items.map((item) => (
                  <li key={item.itemId} className="flex justify-between">
                    <span>
                      {item.title} × {item.quantity}
                    </span>
                    <span>{formatInrFromPaise(item.lineTotalPaise)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {discountPaise > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>Discount</span>
              <span>-{formatInrFromPaise(discountPaise)}</span>
            </div>
          )}
          <div className="flex justify-between text-base font-bold">
            <span>Total</span>
            <span>{formatInrFromPaise(Math.max(0, cart.subtotalPaise - discountPaise))}</span>
          </div>
        </div>
      </aside>
    </div>
  );
}
