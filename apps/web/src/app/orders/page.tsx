import { StorefrontShell } from '@/components/layout/storefront-shell';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { getServerCartIdentity } from '@/lib/auth';
import { formatInrFromPaise } from '@/lib/money';
import { getCustomerOrders } from '@ecommerce/commerce';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import { ShoppingBag } from 'lucide-react';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function CustomerOrdersPage() {
  const [identity, env] = await Promise.all([getServerCartIdentity(), Promise.resolve(getEnv())]);
  const list = await getCustomerOrders(getDb(), identity);

  return (
    <StorefrontShell brandName={env.APP_NAME}>
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <PageHeader
          title="My Orders"
          description="Track your multi-merchant orders, payment status, and deliveries."
          breadcrumbs={[{ label: 'Storefront', href: '/' }, { label: 'My Orders' }]}
        />

        {list.length === 0 ? (
          <EmptyState
            icon={ShoppingBag}
            title="No orders found"
            description="Orders placed from your account or current browser session will appear here."
            action={
              <Button asChild>
                <Link href="/">Browse Marketplace</Link>
              </Button>
            }
          />
        ) : (
          <div className="space-y-3">
            {list.map((order) => (
              <Link key={order.id} href={`/orders/${order.id}`} className="block">
                <Card className="transition-colors hover:border-foreground/30">
                  <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                    <div>
                      <p className="font-mono text-sm font-semibold">{order.orderNumber}</p>
                      <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                        {order.createdAt.toISOString().slice(0, 10)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusBadge status={order.paymentStatus} />
                      <StatusBadge status={order.status} />
                      <span className="font-bold tabular-nums">
                        {formatInrFromPaise(order.totalPaise)}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </main>
    </StorefrontShell>
  );
}
