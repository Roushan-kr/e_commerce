import { MerchantShell } from '@/components/layout/merchant-shell';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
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
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import { listCoupons } from '@ecommerce/promotions';
import { Tag } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function MerchantPromotionsPage() {
  const { session, membership } = await requireMerchantPage();
  const env = getEnv();
  const list = await listCoupons(getDb(), membership.merchantId);
  const storeUrl = `${env.DEFAULT_STORE_PROTOCOL}://${membership.merchantSlug}.${env.ROOT_DOMAIN}`;

  return (
    <MerchantShell user={session.user} membership={membership} storeUrl={storeUrl}>
      <PageHeader
        title={`Store Promotions (${list.length})`}
        description="Manage merchant-funded coupon codes and track redemptions."
        breadcrumbs={[{ label: 'Overview', href: '/dashboard' }, { label: 'Promotions' }]}
      />

      {list.length === 0 ? (
        <EmptyState
          icon={Tag}
          title="No merchant-funded coupons yet"
          description="Coupons created for your store will appear here."
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Redemptions</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-mono font-semibold">{c.code}</TableCell>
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
    </MerchantShell>
  );
}
