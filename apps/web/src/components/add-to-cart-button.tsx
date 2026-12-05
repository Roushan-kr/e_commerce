'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ShoppingCart } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

export function AddToCartButton({
  productId,
  disabled,
}: {
  productId: string;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(false);
  const [added, setAdded] = useState(false);

  async function handleAdd() {
    setLoading(true);
    setAdded(false);

    try {
      const res = await fetch('/api/cart/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId, quantity }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.message ?? 'Could not add item to cart');
      } else {
        setAdded(true);
        toast.success('Added to cart');
        router.refresh();
      }
    } catch {
      toast.error('Network error.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-6 space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Input
          type="number"
          min={1}
          max={50}
          value={quantity}
          onChange={(e) => setQuantity(Math.max(1, Number.parseInt(e.target.value, 10) || 1))}
          className="w-20"
          aria-label="Quantity"
        />
        <Button type="button" size="lg" disabled={disabled || loading} onClick={handleAdd}>
          <ShoppingCart className="h-4 w-4" />
          {disabled ? 'Out of Stock' : loading ? 'Adding...' : 'Add to Cart'}
        </Button>
        {added && (
          <Button variant="outline" size="lg" asChild>
            <Link href="/cart">View Cart →</Link>
          </Button>
        )}
      </div>
    </div>
  );
}
