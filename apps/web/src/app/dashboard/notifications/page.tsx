import { MerchantShell } from '@/components/layout/merchant-shell';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { requireMerchantPage } from '@/lib/auth';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import { listMerchantNotifications } from '@ecommerce/notifications';
import { Bell } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function MerchantNotificationsPage() {
  const { session, membership } = await requireMerchantPage();
  const env = getEnv();
  const list = await listMerchantNotifications(getDb(), membership.merchantId);
  const storeUrl = `${env.DEFAULT_STORE_PROTOCOL}://${membership.merchantSlug}.${env.ROOT_DOMAIN}`;

  return (
    <MerchantShell user={session.user} membership={membership} storeUrl={storeUrl}>
      <PageHeader
        title={`Store Notifications (${list.length})`}
        description="Operational alerts for new orders, shipments, and reviews."
        breadcrumbs={[{ label: 'Overview', href: '/dashboard' }, { label: 'Notifications' }]}
      />

      {list.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications yet"
          description="Store operational alerts will appear here."
        />
      ) : (
        <div className="space-y-3">
          {list.map((n) => (
            <Card key={n.id}>
              <CardHeader className="pb-2">
                <CardTitle>{n.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">{n.body}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </MerchantShell>
  );
}
