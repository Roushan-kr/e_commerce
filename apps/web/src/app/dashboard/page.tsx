import { MerchantShell } from '@/components/layout/merchant-shell';
import { KpiCard } from '@/components/shared/kpi-card';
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
import { getMerchantSuborders } from '@ecommerce/commerce';
import { getEnv } from '@ecommerce/config';
import { eq, getDb, products } from '@ecommerce/db';
import { getMerchantLedgerSummary } from '@ecommerce/ledger';
import { AlertTriangle, CheckCircle2, Package, Plus, ShoppingBag, Wallet } from 'lucide-react';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function MerchantDashboardPage() {
  const { session, membership } = await requireMerchantPage();
  const env = getEnv();
  const db = getDb();

  const [storeProducts, suborders, ledger] = await Promise.all([
    db
      .select({ status: products.status })
      .from(products)
      .where(eq(products.merchantId, membership.merchantId)),
    getMerchantSuborders(db, membership.merchantId),
    getMerchantLedgerSummary(db, membership.merchantId),
  ]);

  const activeCount = storeProducts.filter((p) => p.status === 'active').length;
  const draftCount = storeProducts.filter((p) => p.status === 'draft').length;
  const pendingOrders = suborders.filter(
    (s) => s.suborder.status === 'pending' || s.suborder.status === 'confirmed',
  ).length;
  const storeUrl = `${env.DEFAULT_STORE_PROTOCOL}://${membership.merchantSlug}.${env.ROOT_DOMAIN}`;

  return (
    <MerchantShell user={session.user} membership={membership} storeUrl={storeUrl}>
      <PageHeader
        title="Store Overview"
        description={`Signed in as ${session.user.email}`}
        actions={
          <Button asChild>
            <Link href="/dashboard/products/new">
              <Plus className="h-4 w-4" />
              Add Product
            </Link>
          </Button>
        }
      />

      {membership.merchantStatus !== 'APPROVED' && (
        <Card className="mb-6 border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30">
          <CardContent className="flex items-start gap-3 p-4 text-sm text-amber-900 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              Your store status is currently <strong>{membership.merchantStatus}</strong>. Product
              management and storefront publishing are enabled once approved by the platform owner.
            </div>
          </CardContent>
        </Card>
      )}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Total Products"
          value={storeProducts.length}
          hint={`${draftCount} draft`}
          icon={Package}
        />
        <KpiCard
          label="Active Catalogue"
          value={activeCount}
          hint="Live on storefront"
          icon={CheckCircle2}
          valueClassName="text-emerald-600 dark:text-emerald-400"
        />
        <KpiCard
          label="Store Orders"
          value={suborders.length}
          hint={`${pendingOrders} awaiting fulfillment`}
          icon={ShoppingBag}
        />
        <KpiCard
          label="Net Payable"
          value={formatInrFromPaise(ledger.balancePaise)}
          hint="After platform commission"
          icon={Wallet}
          valueClassName="text-emerald-600 dark:text-emerald-400"
        />
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Orders</CardTitle>
              <CardDescription>Latest suborders allocated to your store</CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link href="/dashboard/orders">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {suborders.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">No orders received yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Suborder #</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Net Payable</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {suborders.slice(0, 5).map(({ suborder, customerName }) => (
                    <TableRow key={suborder.id}>
                      <TableCell>
                        <Link
                          href={`/dashboard/orders/${suborder.id}`}
                          className="font-mono text-xs font-medium hover:underline"
                        >
                          {suborder.merchantOrderNumber}
                        </Link>
                      </TableCell>
                      <TableCell>{customerName}</TableCell>
                      <TableCell className="tabular-nums font-medium">
                        {formatInrFromPaise(suborder.merchantAmountPaise)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={suborder.status} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>Common store management workflows</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Button variant="outline" asChild className="justify-start">
              <Link href="/dashboard/products/new">Create new product</Link>
            </Button>
            <Button variant="outline" asChild className="justify-start">
              <Link href="/dashboard/orders">Fulfill pending orders</Link>
            </Button>
            <Button variant="outline" asChild className="justify-start">
              <Link href="/dashboard/shipping">Manage shipments &amp; AWBs</Link>
            </Button>
            <Button variant="outline" asChild className="justify-start">
              <Link href="/dashboard/settings/pickup-addresses">Configure pickup addresses</Link>
            </Button>
            <Button variant="outline" asChild className="justify-start">
              <Link href="/dashboard/settings">Update store branding</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </MerchantShell>
  );
}
