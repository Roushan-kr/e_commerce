import { MerchantShell } from '@/components/layout/merchant-shell';
import { EmptyState } from '@/components/shared/empty-state';
import { KpiCard } from '@/components/shared/kpi-card';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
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
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import { getMerchantLedgerSummary } from '@ecommerce/ledger';
import { ListOrdered, Receipt, Wallet } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function MerchantLedgerPage() {
  const { session, membership } = await requireMerchantPage();
  const env = getEnv();
  const summary = await getMerchantLedgerSummary(getDb(), membership.merchantId);
  const totalCommissionsPaise = summary.commissions.reduce((acc, c) => acc + c.amountPaise, 0);
  const storeUrl = `${env.DEFAULT_STORE_PROTOCOL}://${membership.merchantSlug}.${env.ROOT_DOMAIN}`;

  return (
    <MerchantShell user={session.user} membership={membership} storeUrl={storeUrl}>
      <PageHeader
        title="Financial Ledger & Payables"
        description="Track net merchant payables, platform commission deductions, and ledger entries."
        breadcrumbs={[{ label: 'Overview', href: '/dashboard' }, { label: 'Ledger' }]}
      />

      <section className="mb-6 grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Net Payable Balance"
          value={formatInrFromPaise(summary.balancePaise)}
          icon={Wallet}
          valueClassName="text-emerald-600 dark:text-emerald-400"
        />
        <KpiCard
          label="Platform Commissions"
          value={formatInrFromPaise(totalCommissionsPaise)}
          icon={Receipt}
        />
        <KpiCard
          label="Ledger Entries"
          value={summary.entries.length}
          icon={ListOrdered}
        />
      </section>

      {summary.payables.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="No payables recorded yet"
          description="Payable allocations appear here automatically once customer orders are paid."
        />
      ) : (
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Payables ({summary.payables.length})</CardTitle>
            <CardDescription>Per-suborder merchant payable allocations</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Suborder</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summary.payables.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-xs">{p.merchantOrderId.slice(0, 8)}</TableCell>
                    <TableCell className="font-semibold tabular-nums">
                      {formatInrFromPaise(p.amountPaise)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={p.status} />
                    </TableCell>
                    <TableCell className="text-muted-foreground tabular-nums">
                      {p.createdAt.toISOString().slice(0, 10)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </MerchantShell>
  );
}
