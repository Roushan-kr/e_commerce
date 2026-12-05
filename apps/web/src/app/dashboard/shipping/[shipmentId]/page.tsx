import { MerchantShell } from '@/components/layout/merchant-shell';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireMerchantPage } from '@/lib/auth';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import { getMerchantShipmentDetail, listShipmentNdrs } from '@ecommerce/shipping';
import { AlertTriangle } from 'lucide-react';
import { notFound } from 'next/navigation';
import { ShipmentActions } from './shipment-actions';

export const dynamic = 'force-dynamic';

export default async function MerchantShipmentDetailPage({
  params,
}: {
  params: Promise<{ shipmentId: string }>;
}) {
  const { session, membership } = await requireMerchantPage();
  const { shipmentId } = await params;
  const env = getEnv();
  const db = getDb();

  const detail = await getMerchantShipmentDetail(db, membership.merchantId, shipmentId).catch(
    () => null,
  );
  if (!detail) {
    notFound();
  }

  const ndrs = await listShipmentNdrs(db, membership.merchantId, shipmentId);
  const { shipment, events } = detail;
  const storeUrl = `${env.DEFAULT_STORE_PROTOCOL}://${membership.merchantSlug}.${env.ROOT_DOMAIN}`;

  return (
    <MerchantShell user={session.user} membership={membership} storeUrl={storeUrl}>
      <PageHeader
        title={`Shipment ${shipment.awbCode ?? shipment.id.slice(0, 8)}`}
        description={`Courier: ${shipment.courierName ?? shipment.provider}`}
        breadcrumbs={[
          { label: 'Overview', href: '/dashboard' },
          { label: 'Shipping', href: '/dashboard/shipping' },
          { label: shipment.awbCode ?? shipment.id.slice(0, 8) },
        ]}
        actions={<StatusBadge status={shipment.status} />}
      />

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Fulfillment Actions</CardTitle>
            <CardDescription>Assign AWB, schedule carrier pickup, or download label</CardDescription>
          </CardHeader>
          <CardContent>
            <ShipmentActions
              shipmentId={shipment.id}
              status={shipment.status}
              hasAwb={Boolean(shipment.awbCode)}
              labelUrl={shipment.labelUrl}
            />
          </CardContent>
        </Card>

        {ndrs.length > 0 && (
          <Card className="border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
                <AlertTriangle className="h-4 w-4" />
                NDR Events ({ndrs.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-amber-900 dark:text-amber-200">
              {ndrs.map((n) => (
                <div key={n.id} className="flex items-center justify-between gap-2">
                  <span>
                    <strong>{n.reasonCode}</strong>: {n.reasonDescription}
                  </span>
                  <StatusBadge status={n.status} />
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Tracking Events ({events.length})</CardTitle>
            <CardDescription>Chronological carrier scan history</CardDescription>
          </CardHeader>
          <CardContent>
            {events.length === 0 ? (
              <p className="text-sm text-muted-foreground">No tracking events recorded yet.</p>
            ) : (
              <ul className="space-y-4 border-l-2 border-border pl-4 text-sm">
                {events.map((ev) => (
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
          </CardContent>
        </Card>
      </div>
    </MerchantShell>
  );
}
