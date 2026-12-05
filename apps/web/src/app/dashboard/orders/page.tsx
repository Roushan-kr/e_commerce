import { MerchantShell } from '@/components/layout/merchant-shell';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
import { getMerchantSuborders } from '@ecommerce/commerce';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import { ShoppingBag } from 'lucide-react';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function MerchantOrdersPage() {
  const { session, membership } = await requireMerchantPage();
  const env = getEnv();
  const rows = await getMerchantSuborders(getDb(), membership.merchantId);
  const storeUrl = `${env.DEFAULT_STORE_PROTOCOL}://${membership.merchantSlug}.${env.ROOT_DOMAIN}`;

  return (
    <MerchantShell user={session.user} membership={membership} storeUrl={storeUrl}>
      <PageHeader
        title={`Merchant Orders (${rows.length})`}
        description="View suborders allocated to your store, commission deductions, and fulfillment status."
        breadcrumbs={[{ label: 'Overview', href: '/dashboard' }, { label: 'Orders' }]}
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="No orders yet"
          description="Orders containing your store's products will appear here."
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Suborder #</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Subtotal</TableHead>
                <TableHead>Commission</TableHead>
                <TableHead>Net Payable</TableHead>
                <TableHead>Payment</TableHead>
                <TableHead>Fulfillment</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ suborder, customerName, paymentStatus }) => (
                <TableRow key={suborder.id}>
                  <TableCell className="font-mono text-xs font-medium">
                    {suborder.merchantOrderNumber}
                  </TableCell>
                  <TableCell>{customerName}</TableCell>
                  <TableCell className="tabular-nums">
                    {formatInrFromPaise(suborder.subtotalPaise)}
                  </TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {formatInrFromPaise(suborder.commissionPaise)}
                  </TableCell>
                  <TableCell className="tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                    {formatInrFromPaise(suborder.merchantAmountPaise)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={paymentStatus} />
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={suborder.status} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/dashboard/orders/${suborder.id}`}>Manage</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </MerchantShell>
  );
}
