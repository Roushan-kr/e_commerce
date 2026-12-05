import { StorefrontShell } from '@/components/layout/storefront-shell';
import { PageHeader } from '@/components/shared/page-header';
import { getServerCartIdentity } from '@/lib/auth';
import { getCartSummary } from '@ecommerce/commerce';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import { CartClient } from './cart-client';

export const dynamic = 'force-dynamic';

export default async function CartPage() {
  const [identity, env] = await Promise.all([getServerCartIdentity(), Promise.resolve(getEnv())]);
  const cart = await getCartSummary(getDb(), identity);

  return (
    <StorefrontShell brandName={env.APP_NAME} cartCount={cart.itemCount}>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <PageHeader
          title="Shopping Cart"
          description="Items are grouped by merchant and split into independent suborders at checkout."
          breadcrumbs={[{ label: 'Storefront', href: '/' }, { label: 'Cart' }]}
        />
        <CartClient initialCart={cart} />
      </main>
    </StorefrontShell>
  );
}
