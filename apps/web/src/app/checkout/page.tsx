import { StorefrontShell } from '@/components/layout/storefront-shell';
import { PageHeader } from '@/components/shared/page-header';
import { getServerCartIdentity, getServerSession } from '@/lib/auth';
import { getCartSummary } from '@ecommerce/commerce';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import { redirect } from 'next/navigation';
import { CheckoutForm } from './checkout-form';

export const dynamic = 'force-dynamic';

export default async function CheckoutPage() {
  const [session, identity, env] = await Promise.all([
    getServerSession(),
    getServerCartIdentity(),
    Promise.resolve(getEnv()),
  ]);
  const cart = await getCartSummary(getDb(), identity);

  if (cart.items.length === 0) {
    redirect('/cart');
  }

  return (
    <StorefrontShell brandName={env.APP_NAME} cartCount={cart.itemCount}>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <PageHeader
          title="Checkout"
          description="Complete your shipping details to place your multi-merchant order."
          breadcrumbs={[
            { label: 'Storefront', href: '/' },
            { label: 'Cart', href: '/cart' },
            { label: 'Checkout' },
          ]}
        />
        <CheckoutForm
          cart={cart}
          defaultName={session?.user.name}
          defaultEmail={session?.user.email}
        />
      </main>
    </StorefrontShell>
  );
}
