import { StorefrontShell } from '@/components/layout/storefront-shell';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getServerCartIdentity } from '@/lib/auth';
import { formatInrFromPaise } from '@/lib/money';
import { getCustomerOrderById } from '@ecommerce/commerce';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MockPaymentButtons } from './mock-payment-buttons';

export const dynamic = 'force-dynamic';

export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ orderId?: string }>;
}) {
  const { orderId } = await searchParams;
  if (!orderId) {
    notFound();
  }

  const [identity, env] = await Promise.all([getServerCartIdentity(), Promise.resolve(getEnv())]);
  const detail = await getCustomerOrderById(getDb(), orderId, identity).catch(() => null);
  if (!detail) {
    notFound();
  }

  const { order, merchantOrders } = detail;

  return (
    <StorefrontShell brandName={env.APP_NAME}>
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <PageHeader
          title={`Order ${order.orderNumber}`}
          description={`Total: ${formatInrFromPaise(order.totalPaise)}`}
          breadcrumbs={[
            { label: 'Storefront', href: '/' },
            { label: 'Orders', href: '/orders' },
            { label: order.orderNumber },
          ]}
          actions={
            <div className="flex items-center gap-2">
              <StatusBadge status={order.paymentStatus} />
              <StatusBadge status={order.status} />
            </div>
          }
        />

        <div className="space-y-6">
          <MockPaymentButtons orderId={order.id} paymentStatus={order.paymentStatus} />

          {merchantOrders.map(({ suborder, merchantName, items }) => (
            <Card key={suborder.id}>
              <CardHeader className="flex flex-row items-center justify-between border-b border-border py-4">
                <div>
                  <CardTitle>{merchantName}</CardTitle>
                  <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                    Suborder: {suborder.merchantOrderNumber}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge status={suborder.status} />
                  <span className="font-semibold tabular-nums">
                    {formatInrFromPaise(suborder.subtotalPaise)}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <ul className="divide-y divide-border text-sm">
                  {items.map((item) => (
                    <li key={item.id} className="flex justify-between px-6 py-3">
                      <span>
                        {item.productName} × {item.quantity}
                      </span>
                      <span className="tabular-nums">{formatInrFromPaise(item.lineTotalPaise)}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}

          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link href={`/orders/${order.id}`}>View Full Order Details →</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/">Continue Shopping</Link>
            </Button>
          </div>
        </div>
      </main>
    </StorefrontShell>
  );
}
