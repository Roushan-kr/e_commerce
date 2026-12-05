'use client';

import { EmptyState } from '@/components/shared/empty-state';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatInrFromPaise } from '@/lib/money';
import type { CartSummary } from '@ecommerce/commerce';
import { Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';

export function CartClient({ initialCart }: { initialCart: CartSummary }) {
  const [cart, setCart] = useState<CartSummary>(initialCart);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function updateQty(itemId: string, quantity: number) {
    setBusyId(itemId);
    const res = await fetch(`/api/cart/items/${itemId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quantity }),
    });
    const data = await res.json().catch(() => ({}));
    setBusyId(null);
    if (!res.ok) {
      toast.error(data.message ?? 'Failed to update quantity');
      return;
    }
    setCart(data.cart);
  }

  async function removeItem(itemId: string) {
    setBusyId(itemId);
    const res = await fetch(`/api/cart/items/${itemId}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    setBusyId(null);
    if (res.ok) {
      setCart(data.cart);
      toast.success('Item removed');
    }
  }

  async function clearAll() {
    setBusyId('all');
    const res = await fetch('/api/cart', { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    setBusyId(null);
    if (res.ok) {
      setCart(data.cart);
      toast.success('Cart cleared');
    }
  }

  if (cart.items.length === 0) {
    return (
      <EmptyState
        icon={ShoppingCart}
        title="Your cart is empty"
        description="Browse the marketplace or merchant storefronts to add items."
        action={
          <Button asChild>
            <Link href="/">Continue Shopping</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        {cart.merchantGroups.map((group) => (
          <Card key={group.merchantId}>
            <CardHeader className="flex flex-row items-center justify-between border-b border-border py-4">
              <CardTitle>{group.merchantName}</CardTitle>
              <span className="text-sm text-muted-foreground tabular-nums">
                Subtotal: {formatInrFromPaise(group.subtotalPaise)}
              </span>
            </CardHeader>

            <CardContent className="divide-y divide-border p-0">
              {group.items.map((item) => (
                <div
                  key={item.itemId}
                  className="flex flex-wrap items-center justify-between gap-4 p-5"
                >
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/products/${item.slug}`}
                      className="font-medium hover:underline"
                    >
                      {item.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                      {formatInrFromPaise(item.unitPricePaise)} each · {item.availableStock} available
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-8 w-8"
                      aria-label="Decrease quantity"
                      disabled={busyId === item.itemId}
                      onClick={() => updateQty(item.itemId, item.quantity - 1)}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </Button>
                    <span className="w-7 text-center text-sm font-medium tabular-nums">
                      {item.quantity}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-8 w-8"
                      aria-label="Increase quantity"
                      disabled={busyId === item.itemId}
                      onClick={() => updateQty(item.itemId, item.quantity + 1)}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                    <span className="w-24 text-right font-semibold tabular-nums">
                      {formatInrFromPaise(item.lineTotalPaise)}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive"
                      aria-label="Remove item"
                      disabled={busyId === item.itemId}
                      onClick={() => removeItem(item.itemId)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>

      <div>
        <Card className="sticky top-24">
          <CardHeader>
            <CardTitle>Cart Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>
                  Items ({cart.itemCount}) across {cart.merchantGroups.length} merchant
                  {cart.merchantGroups.length === 1 ? '' : 's'}
                </span>
                <span className="tabular-nums">{formatInrFromPaise(cart.subtotalPaise)}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-3 text-base font-bold">
                <span>Estimated Total</span>
                <span className="tabular-nums">{formatInrFromPaise(cart.subtotalPaise)}</span>
              </div>
            </div>

            <Button asChild className="w-full" size="lg">
              <Link href="/checkout">Proceed to Checkout →</Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={busyId === 'all'}
              onClick={clearAll}
            >
              Clear Cart
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
