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
import { listAdminNotificationsAndOutbox } from '@ecommerce/notifications';
import { Bell } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function AdminNotificationsPage() {
  const session = await requireAdminPage();
  const data = await listAdminNotificationsAndOutbox(getDb());

  return (
    <AdminShell user={session.user}>
      <PageHeader
        title={`Notification Delivery (${data.outbox.length})`}
        description="Monitor in-app and email notification outbox delivery attempts."
        breadcrumbs={[{ label: 'Overview', href: '/admin' }, { label: 'Notifications' }]}
      />

      {data.outbox.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No outbox deliveries yet"
          description="Notification delivery records will appear here as events are dispatched."
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Channel</TableHead>
                <TableHead>Recipient</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Attempts</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.outbox.map((o) => (
                <TableRow key={o.id}>
                  <TableCell>
                    <Badge variant="outline" className="uppercase">
                      {o.channel}
                    </Badge>
                  </TableCell>
                  <TableCell>{o.recipientEmail ?? 'in-app'}</TableCell>
                  <TableCell>
                    <StatusBadge status={o.status} />
                  </TableCell>
                  <TableCell className="tabular-nums">{o.attempts}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </AdminShell>
  );
}
