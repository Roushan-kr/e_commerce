import { getServerCartIdentity, getServerSession } from '@/lib/auth';
import { getCartSummary } from '@ecommerce/commerce';
import { getDb } from '@ecommerce/db';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CheckoutForm } from './checkout-form';

export const dynamic = 'force-dynamic';

export default async function CheckoutPage() {
  const [session, identity] = await Promise.all([getServerSession(), getServerCartIdentity()]);
  const cart = await getCartSummary(getDb(), identity);

  if (cart.items.length === 0) {
    redirect('/cart');
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <div className="mb-6">
        <Link href="/cart" className="text-sm text-neutral-500 hover:underline">
          ← Back to Cart
        </Link>
        <h1 className="mt-2 text-2xl font-bold">Checkout</h1>
      </div>

      <CheckoutForm
        cart={cart}
        defaultName={session?.user.name}
        defaultEmail={session?.user.email}
      />
    </main>
  );
}
