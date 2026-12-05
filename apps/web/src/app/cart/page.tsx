import { getServerCartIdentity } from '@/lib/auth';
import { getCartSummary } from '@ecommerce/commerce';
import { getDb } from '@ecommerce/db';
import Link from 'next/link';
import { CartClient } from './cart-client';

export const dynamic = 'force-dynamic';

export default async function CartPage() {
  const identity = await getServerCartIdentity();
  const cart = await getCartSummary(getDb(), identity);

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <Link href="/" className="text-sm text-neutral-500 hover:underline">
            ← Back to Storefront
          </Link>
          <h1 className="mt-2 text-2xl font-bold">Shopping Cart</h1>
        </div>
        <Link href="/orders" className="text-sm font-medium text-neutral-700 hover:underline">
          My Orders →
        </Link>
      </div>

      <CartClient initialCart={cart} />
    </main>
  );
}
