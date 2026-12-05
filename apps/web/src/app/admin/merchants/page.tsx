import { AdminShell } from '@/components/layout/admin-shell';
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
import { requireAdminPage } from '@/lib/auth';
import { getEnv } from '@ecommerce/config';
import { desc, getDb, merchants } from '@ecommerce/db';
import { ExternalLink, Plus, Store } from 'lucide-react';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function AdminMerchantsPage() {
  const session = await requireAdminPage();
  const env = getEnv();
  const db = getDb();

  const rows = await db.select().from(merchants).orderBy(desc(merchants.createdAt));

  return (
    <AdminShell user={session.user}>
      <PageHeader
        title="Merchants"
        description="Manage merchant onboarding, approval status, and platform commission rates."
        breadcrumbs={[{ label: 'Overview', href: '/admin' }, { label: 'Merchants' }]}
        actions={
          <Button asChild>
            <Link href="/admin/merchants/new">
              <Plus className="h-4 w-4" />
              Onboard Merchant
            </Link>
          </Button>
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={Store}
          title="No merchants registered yet"
          description="Onboard your first merchant to provision an independent storefront and dashboard."
          action={
            <Button asChild>
              <Link href="/admin/merchants/new">Onboard Merchant</Link>
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Store Name</TableHead>
                <TableHead>Storefront URL</TableHead>
                <TableHead>Commission</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((m) => {
                const storeUrl = `${env.DEFAULT_STORE_PROTOCOL}://${m.slug}.${env.ROOT_DOMAIN}`;
                return (
                  <TableRow key={m.id}>
                    <TableCell className="font-medium">{m.name}</TableCell>
                    <TableCell>
                      <a
                        href={storeUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-info hover:underline"
                      >
                        {m.slug}.{env.ROOT_DOMAIN}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {(m.commissionBps / 100).toFixed(2)}%
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={m.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" asChild>
                        <Link href={`/admin/merchants/${m.id}`}>Manage</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}
    </AdminShell>
  );
}
