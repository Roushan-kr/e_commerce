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
import { listAdminTickets } from '@ecommerce/support';
import { LifeBuoy } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function AdminSupportPage() {
  const session = await requireAdminPage();
  const tickets = await listAdminTickets(getDb());

  return (
    <AdminShell user={session.user}>
      <PageHeader
        title={`Support & Grievances (${tickets.length})`}
        description="Track customer support tickets, order disputes, and statutory grievance timelines."
        breadcrumbs={[{ label: 'Overview', href: '/admin' }, { label: 'Support' }]}
      />

      {tickets.length === 0 ? (
        <EmptyState
          icon={LifeBuoy}
          title="No support tickets"
          description="Customer and merchant support tickets will appear here."
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Reference</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead>Customer</TableHead>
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
                  <TableCell className="text-muted-foreground">{t.customerEmail}</TableCell>
                  <TableCell className="capitalize">{t.category.replace(/_/g, ' ')}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        t.priority === 'urgent' || t.priority === 'high' ? 'destructive' : 'outline'
                      }
                      className="capitalize"
                    >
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
    </AdminShell>
  );
}
