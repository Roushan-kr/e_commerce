import { AdminShell } from '@/components/layout/admin-shell';
import { EmptyState } from '@/components/shared/empty-state';
import { KpiCard } from '@/components/shared/kpi-card';
import { PageHeader } from '@/components/shared/page-header';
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
import { getDb } from '@ecommerce/db';
import { getPlatformLedgerSummary } from '@ecommerce/ledger';
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, Wallet } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function AdminLedgerPage() {
  const session = await requireAdminPage();
  const summary = await getPlatformLedgerSummary(getDb());

  return (
    <AdminShell user={session.user}>
      <PageHeader
        title="Platform Financial Ledger"
        description="Immutable double-entry accounting journals across customer collections, merchant payables, and commissions."
        breadcrumbs={[{ label: 'Overview', href: '/admin' }, { label: 'Ledger' }]}
      />

      <section className="mb-6 grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total Debits"
          value={formatInrFromPaise(summary.totalDebitsPaise)}
          icon={ArrowUpRight}
        />
        <KpiCard
          label="Total Credits"
          value={formatInrFromPaise(summary.totalCreditsPaise)}
          icon={ArrowDownLeft}
        />
        <KpiCard
          label="Ledger Integrity"
          value={summary.isBalanced ? 'Balanced' : 'Unbalanced'}
          hint={`${summary.journals.length} recent journals`}
          icon={CheckCircle2}
          valueClassName={
            summary.isBalanced ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive'
          }
        />
      </section>

      {summary.journals.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="No ledger journals recorded yet"
          description="Journals are automatically created when order payments or refunds settle."
        />
      ) : (
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Recent Journals ({summary.journals.length})</CardTitle>
            <CardDescription>Balanced double-entry ledger transactions</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Reference</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summary.journals.map((j) => (
                  <TableRow key={j.id}>
                    <TableCell className="font-mono text-xs">
                      {j.referenceType}:{j.referenceId.slice(0, 8)}
                    </TableCell>
                    <TableCell>{j.description}</TableCell>
                    <TableCell className="text-muted-foreground tabular-nums">
                      {j.createdAt.toISOString().slice(0, 19).replace('T', ' ')}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </AdminShell>
  );
}
