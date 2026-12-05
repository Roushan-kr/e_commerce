import { MerchantShell } from '@/components/layout/merchant-shell';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { requireMerchantPage } from '@/lib/auth';
import { formatInrFromPaise } from '@/lib/money';
import { getMerchantSuborderById } from '@ecommerce/commerce';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import { Truck } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SuborderStatusActions } from './suborder-status-actions';

export const dynamic = 'force-dynamic';

export default async function MerchantOrderDetailPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { session, membership } = await requireMerchantPage();
  const { orderId } = await params;
  const env = getEnv();

  const detail = await getMerchantSuborderById(
    getDb(),
    membership.merchantId,
    orderId,
  ).catch(() => null);

  if (!detail) {
    notFound();
  }

  const { suborder, order, items } = detail;
  const storeUrl = `${env.DEFAULT_STORE_PROTOCOL}://${membership.merchantSlug}.${env.ROOT_DOMAIN}`;

  return (
    <MerchantShell user={session.user} membership={membership} storeUrl={storeUrl}>
      <PageHeader
        title={suborder.merchantOrderNumber}
        description={`Parent Order: ${order.orderNumber} · Customer: ${order.customerName}`}
        breadcrumbs={[
          { label: 'Overview', href: '/dashboard' },
          { label: 'Orders', href: '/dashboard/orders' },
          { label: suborder.merchantOrderNumber },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge status={order.paymentStatus} />
            <StatusBadge status={suborder.status} />
            <Button variant="outline" size="sm" asChild>
              <Link href={`/dashboard/orders/${suborder.id}/shipping`}>
                <Truck className="h-4 w-4" />
                Manage Shipping
              </Link>
            </Button>
          </div>
        }
      />

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Financial Snapshot</CardTitle>
            <CardDescription>Immutable commission and payable amounts captured at checkout</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">
                  {formatInrFromPaise(suborder.subtotalPaise)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">
                  Platform Commission ({(suborder.commissionRateBps / 100).toFixed(2)}%)
                </dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums text-muted-foreground">
                  {formatInrFromPaise(suborder.commissionPaise)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Merchant Payable</dt>
                <dd className="mt-1 text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatInrFromPaise(suborder.merchantAmountPaise)}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Items ({items.length})</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>Unit Price</TableHead>
                  <TableHead>Qty</TableHead>
                  <TableHead className="text-right">Line Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">{item.productName}</TableCell>
                    <TableCell className="tabular-nums">
                      {formatInrFromPaise(item.unitPricePaise)}
                    </TableCell>
                    <TableCell className="tabular-nums">{item.quantity}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatInrFromPaise(item.lineTotalPaise)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Order Status Transition</CardTitle>
            <CardDescription>Advance fulfillment status along allowed workflow transitions</CardDescription>
          </CardHeader>
          <CardContent>
            <SuborderStatusActions orderId={suborder.id} currentStatus={suborder.status} />
          </CardContent>
        </Card>
      </div>
    </MerchantShell>
  );
}
