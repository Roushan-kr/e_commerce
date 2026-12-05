import { AdminShell } from '@/components/layout/admin-shell';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireAdminPage } from '@/lib/auth';
import { getEnv } from '@ecommerce/config';
import { eq, getDb, merchantUsers, merchants, users } from '@ecommerce/db';
import { ExternalLink } from 'lucide-react';
import { notFound } from 'next/navigation';
import { MerchantStatusActions } from './merchant-status-actions';

export const dynamic = 'force-dynamic';

export default async function AdminMerchantDetailPage({
  params,
}: {
  params: Promise<{ merchantId: string }>;
}) {
  const session = await requireAdminPage();
  const { merchantId } = await params;
  const env = getEnv();
  const db = getDb();

  const [merchant] = await db
    .select()
    .from(merchants)
    .where(eq(merchants.id, merchantId))
    .limit(1);

  if (!merchant) {
    notFound();
  }

  const staff = await db
    .select({
      role: merchantUsers.role,
      name: users.name,
      email: users.email,
    })
    .from(merchantUsers)
    .innerJoin(users, eq(merchantUsers.userId, users.id))
    .where(eq(merchantUsers.merchantId, merchant.id));

  const storeUrl = `${env.DEFAULT_STORE_PROTOCOL}://${merchant.slug}.${env.ROOT_DOMAIN}`;

  return (
    <AdminShell user={session.user}>
      <PageHeader
        title={merchant.name}
        description={`Slug: ${merchant.slug}`}
        breadcrumbs={[
          { label: 'Overview', href: '/admin' },
          { label: 'Merchants', href: '/admin/merchants' },
          { label: merchant.name },
        ]}
        actions={<StatusBadge status={merchant.status} />}
      />

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Store Details</CardTitle>
            <CardDescription>Configuration, storefront URL, and contact details</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Storefront URL</dt>
                <dd className="mt-1">
                  <a
                    href={storeUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-info hover:underline"
                  >
                    {storeUrl}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Commission Rate</dt>
                <dd className="mt-1 font-medium tabular-nums">
                  {(merchant.commissionBps / 100).toFixed(2)}% ({merchant.commissionBps} bps)
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Contact Email</dt>
                <dd className="mt-1">{merchant.contactEmail ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Contact Phone</dt>
                <dd className="mt-1">{merchant.contactPhone ?? '—'}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Merchant Governance</CardTitle>
            <CardDescription>Approve or suspend this merchant&apos;s selling privileges</CardDescription>
          </CardHeader>
          <CardContent>
            <MerchantStatusActions merchantId={merchant.id} currentStatus={merchant.status} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Assigned Users</CardTitle>
            <CardDescription>Owners and staff members with access to this store</CardDescription>
          </CardHeader>
          <CardContent>
            {staff.length === 0 ? (
              <p className="text-sm text-muted-foreground">No users assigned.</p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {staff.map((u) => (
                  <li key={u.email} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-medium">{u.name}</p>
                      <p className="text-xs text-muted-foreground">{u.email}</p>
                    </div>
                    <Badge variant="outline">{u.role.replace(/_/g, ' ')}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  );
}
