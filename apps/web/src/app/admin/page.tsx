import { AdminShell } from '@/components/layout/admin-shell';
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
import { requireAdminPage } from '@/lib/auth';
import { formatInrFromPaise } from '@/lib/money';
import { desc, getDb, merchants, orders } from '@ecommerce/db';
import { getPlatformLedgerSummary } from '@ecommerce/ledger';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Plus,
  ShoppingBag,
  Store,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function AdminOverviewPage() {
  const session = await requireAdminPage();
  const db = getDb();

  const [allMerchants, recentOrders, ledgerSummary] = await Promise.all([
    db.select().from(merchants).orderBy(desc(merchants.createdAt)),
    db.select().from(orders).orderBy(desc(orders.createdAt)).limit(5),
    getPlatformLedgerSummary(db),
  ]);

  const approvedCount = allMerchants.filter((m) => m.status === 'APPROVED').length;
  const pendingCount = allMerchants.filter((m) => m.status === 'UNDER_REVIEW').length;
  const suspendedCount = allMerchants.filter((m) => m.status === 'SUSPENDED').length;

  return (
    <AdminShell user={session.user}>
      <PageHeader
        title={`Welcome back, ${session.user.name}`}
        description="Monitor merchant onboarding, platform ledger integrity, and marketplace operations."
        actions={
          <Button asChild>
            <Link href="/admin/merchants/new">
              <Plus className="h-4 w-4" />
              Onboard Merchant
            </Link>
          </Button>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Total Merchants"
          value={allMerchants.length}
          hint={`${approvedCount} approved`}
          icon={Store}
        />
        <KpiCard
          label="Pending Review"
          value={pendingCount}
          hint="Awaiting KYC / approval"
          icon={Clock}
          valueClassName="text-amber-600 dark:text-amber-400"
        />
        <KpiCard
          label="Suspended"
          value={suspendedCount}
          hint="Blocked from selling"
          icon={AlertTriangle}
          valueClassName="text-destructive"
        />
        <KpiCard
          label="Ledger Volume"
          value={formatInrFromPaise(ledgerSummary.totalDebitsPaise)}
          hint={ledgerSummary.isBalanced ? 'Double-entry balanced' : 'Discrepancy detected'}
          icon={ledgerSummary.isBalanced ? CheckCircle2 : Wallet}
          valueClassName={ledgerSummary.isBalanced ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive'}
        />
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Merchants</CardTitle>
              <CardDescription>Latest store registrations and approval states</CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link href="/admin/merchants">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {allMerchants.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">No merchants registered yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Store</TableHead>
                    <TableHead>Commission</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {allMerchants.slice(0, 5).map((m) => (
                    <TableRow key={m.id}>
                      <TableCell>
                        <Link
                          href={`/admin/merchants/${m.id}`}
                          className="font-medium hover:underline"
                        >
                          {m.name}
                        </Link>
                      </TableCell>
                      <TableCell className="tabular-nums text-muted-foreground">
                        {(m.commissionBps / 100).toFixed(2)}%
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={m.status} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Marketplace Orders</CardTitle>
              <CardDescription>Latest parent orders across all storefronts</CardDescription>
            </div>
            <ShoppingBag className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-0">
            {recentOrders.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">No orders placed yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order #</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead>Payment</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentOrders.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="font-mono text-xs font-medium">
                        {o.orderNumber}
                      </TableCell>
                      <TableCell className="tabular-nums font-medium">
                        {formatInrFromPaise(o.totalPaise)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={o.paymentStatus} />
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={o.status} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  );
}
