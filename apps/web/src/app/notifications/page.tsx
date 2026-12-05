import { StorefrontShell } from '@/components/layout/storefront-shell';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { getServerSession } from '@/lib/auth';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import { listUserNotifications } from '@ecommerce/notifications';
import { Bell } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function CustomerNotificationsPage() {
  const [session, env] = await Promise.all([getServerSession(), Promise.resolve(getEnv())]);
  const list = session ? await listUserNotifications(getDb(), session.user.id) : [];

  return (
    <StorefrontShell brandName={env.APP_NAME}>
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <PageHeader
          title="Notifications"
          description="Order confirmations, shipment updates, and account alerts."
          breadcrumbs={[{ label: 'Storefront', href: '/' }, { label: 'Notifications' }]}
        />

        {!session ? (
          <EmptyState
            icon={Bell}
            title="Sign in required"
            description="Please sign in to view your account notifications."
          />
        ) : list.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="No notifications yet"
            description="Updates about your orders and support tickets will appear here."
          />
        ) : (
          <div className="space-y-3">
            {list.map((n) => (
              <Card key={n.id} className={n.isRead ? '' : 'border-foreground/30'}>
                <CardContent className="p-5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold">{n.title}</p>
                      {!n.isRead && <Badge variant="info">New</Badge>}
                    </div>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {n.createdAt.toISOString().slice(0, 10)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{n.body}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>
    </StorefrontShell>
  );
}
