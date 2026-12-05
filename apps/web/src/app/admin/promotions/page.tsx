import { AdminShell } from '@/components/layout/admin-shell';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { requireAdminPage } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { listCoupons } from '@ecommerce/promotions';
import { Tag } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function AdminPromotionsPage() {
  const session = await requireAdminPage();
  const list = await listCoupons(getDb());

  return (
    <AdminShell user={session.user}>
      <PageHeader
        title={`Coupons & Promotions (${list.length})`}
        description="Platform-funded and merchant-funded promotional codes across the marketplace."
        breadcrumbs={[{ label: 'Overview', href: '/admin' }, { label: 'Promotions' }]}
      />

      {list.length === 0 ? (
        <EmptyState
          icon={Tag}
          title="No promotions created yet"
          description="Coupons created by the platform or merchants will appear here."
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Funding</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Redemptions</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-mono font-semibold">{c.code}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="capitalize">
                      {c.fundingOwner}
                    </Badge>
                  </TableCell>
                  <TableCell className="capitalize">{c.discountType}</TableCell>
                  <TableCell className="tabular-nums">
                    {c.currentRedemptions} / {c.maxTotalRedemptions ?? '∞'}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={c.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </AdminShell>
  );
}
