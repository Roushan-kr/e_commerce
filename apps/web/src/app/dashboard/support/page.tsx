import { MerchantShell } from '@/components/layout/merchant-shell';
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
import { requireMerchantPage } from '@/lib/auth';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import { listMerchantTickets } from '@ecommerce/support';
import { LifeBuoy } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function MerchantSupportPage() {
  const { session, membership } = await requireMerchantPage();
  const env = getEnv();
  const tickets = await listMerchantTickets(getDb(), membership.merchantId);
  const storeUrl = `${env.DEFAULT_STORE_PROTOCOL}://${membership.merchantSlug}.${env.ROOT_DOMAIN}`;

  return (
    <MerchantShell user={session.user} membership={membership} storeUrl={storeUrl}>
      <PageHeader
        title={`Support Tickets (${tickets.length})`}
        description="Customer inquiries and order issues assigned to your store."
        breadcrumbs={[{ label: 'Overview', href: '/dashboard' }, { label: 'Support' }]}
      />

      {tickets.length === 0 ? (
        <EmptyState
          icon={LifeBuoy}
          title="No support tickets assigned"
          description="Customer support tickets related to your store will appear here."
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Reference</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tickets.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="font-mono text-xs font-medium">
                    {t.ticketReference}
                  </TableCell>
                  <TableCell className="font-medium">{t.subject}</TableCell>
                  <TableCell className="capitalize">{t.category.replace(/_/g, ' ')}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="capitalize">
                      {t.priority}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={t.status} />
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
