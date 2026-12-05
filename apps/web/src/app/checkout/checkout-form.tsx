'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatInrFromPaise } from '@/lib/money';
import type { CartSummary } from '@ecommerce/commerce';
import { Tag } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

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
    toast.success(`Coupon applied: ${codes.join(', ')}`);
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

      toast.success('Order placed');
      router.push(`/checkout/success?orderId=${data.order.orderId}`);
      router.refresh();
    } catch {
      setError('Network error during checkout.');
      setLoading(false);
    }
  }

  const finalTotalPaise = Math.max(0, cart.subtotalPaise - discountPaise);

  return (
    <div className="grid gap-8 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Contact &amp; Shipping Details</CardTitle>
          <CardDescription>
            All prices and stock are revalidated on the server before reserving inventory.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
                {error}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="chk-name">Full Name *</Label>
                <Input
                  id="chk-name"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="chk-email">Email *</Label>
                <Input
                  id="chk-email"
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="chk-phone">Phone *</Label>
              <Input
                id="chk-phone"
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="9876543210"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="chk-line1">Address Line 1 *</Label>
              <Input
                id="chk-line1"
                required
                value={line1}
                onChange={(e) => setLine1(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="chk-line2">Address Line 2</Label>
              <Input
                id="chk-line2"
                value={line2}
                onChange={(e) => setLine2(e.target.value)}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="chk-city">City *</Label>
                <Input
                  id="chk-city"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="chk-state">State *</Label>
                <Input
                  id="chk-state"
                  required
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="chk-pin">PIN Code *</Label>
                <Input
                  id="chk-pin"
                  required
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                />
              </div>
            </div>

            <div className="rounded-lg border border-border bg-muted/30 p-4">
              <Label htmlFor="chk-coupon" className="flex items-center gap-1.5">
                <Tag className="h-3.5 w-3.5" />
                Promo / Coupon Code
              </Label>
              <div className="mt-2 flex gap-2">
                <Input
                  id="chk-coupon"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="SAVE10"
                />
                <Button type="button" variant="outline" onClick={applyCoupons}>
                  Apply
                </Button>
              </div>
              {appliedCodes.length > 0 && (
                <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400">
                  Applied: {appliedCodes.join(', ')} (−{formatInrFromPaise(discountPaise)})
                </p>
              )}
            </div>

            <Button type="submit" size="lg" disabled={loading} className="w-full">
              {loading
                ? 'Placing Order...'
                : `Place Order (${formatInrFromPaise(finalTotalPaise)})`}
            </Button>
          </form>
        </CardContent>
      </Card>

      <aside>
        <Card className="sticky top-24">
          <CardHeader>
            <CardTitle>Order Summary</CardTitle>
            <CardDescription>
              Split across {cart.merchantGroups.length} merchant suborder
              {cart.merchantGroups.length === 1 ? '' : 's'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {cart.merchantGroups.map((group) => (
              <div key={group.merchantId} className="border-b border-border pb-3">
                <p className="font-semibold">{group.merchantName}</p>
                <ul className="mt-2 space-y-1 text-muted-foreground">
                  {group.items.map((item) => (
                    <li key={item.itemId} className="flex justify-between gap-2">
                      <span className="truncate">
                        {item.title} × {item.quantity}
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {formatInrFromPaise(item.lineTotalPaise)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            <div className="space-y-1.5">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatInrFromPaise(cart.subtotalPaise)}</span>
              </div>
              {discountPaise > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                  <span>Discount</span>
                  <span className="tabular-nums">−{formatInrFromPaise(discountPaise)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-2 text-base font-bold">
                <span>Total</span>
                <span className="tabular-nums">{formatInrFromPaise(finalTotalPaise)}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}
