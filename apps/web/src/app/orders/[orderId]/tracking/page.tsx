import { StorefrontShell } from '@/components/layout/storefront-shell';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getServerCartIdentity } from '@/lib/auth';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import { getOrderTrackingForCustomer } from '@ecommerce/shipping';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function CustomerOrderTrackingPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  const [identity, env] = await Promise.all([getServerCartIdentity(), Promise.resolve(getEnv())]);
  const tracking = await getOrderTrackingForCustomer(getDb(), orderId, identity).catch(
    () => null,
  );

  if (!tracking) {
    notFound();
  }

  return (
    <StorefrontShell brandName={env.APP_NAME}>
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <PageHeader
          title="Shipment Tracking"
          description={`Parent Order: ${tracking.orderNumber}`}
          breadcrumbs={[
            { label: 'Storefront', href: '/' },
            { label: 'My Orders', href: '/orders' },
            { label: tracking.orderNumber, href: `/orders/${orderId}` },
            { label: 'Tracking' },
          ]}
        />

        <div className="space-y-6">
          {tracking.merchantShipments.map((ms) => (
            <Card key={ms.merchantOrderId}>
              <CardHeader className="flex flex-row items-center justify-between border-b border-border py-4">
                <div>
                  <CardTitle>{ms.merchantName}</CardTitle>
                  <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                    Suborder: {ms.merchantOrderNumber}
                  </p>
                </div>
                {ms.shipment ? (
                  <StatusBadge status={ms.shipment.status} />
                ) : (
                  <StatusBadge status="pending" />
                )}
              </CardHeader>

              <CardContent className="pt-4 text-sm">
                {!ms.shipment ? (
                  <p className="text-muted-foreground">
                    Merchant is preparing this suborder for dispatch.
                  </p>
                ) : (
                  <div className="space-y-4">
                    <p className="text-muted-foreground">
                      Courier: <strong className="text-foreground">{ms.shipment.courierName ?? '—'}</strong>{' '}
                      · AWB: <code>{ms.shipment.awbCode ?? 'Pending'}</code>
                    </p>

                    {ms.shipment.events.length === 0 ? (
                      <p className="text-muted-foreground">Awaiting carrier scan events.</p>
                    ) : (
                      <ul className="space-y-3 border-l-2 border-border pl-4">
                        {ms.shipment.events.map((ev) => (
                          <li key={ev.id} className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <StatusBadge status={ev.status} />
                              <span className="font-medium">{ev.description}</span>
                            </div>
                            <p className="text-xs text-muted-foreground tabular-nums">
                              {ev.eventTimestamp.toISOString().slice(0, 19).replace('T', ' ')}
                              {ev.location ? ` · ${ev.location}` : ''}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      </main>
    </StorefrontShell>
  );
}
