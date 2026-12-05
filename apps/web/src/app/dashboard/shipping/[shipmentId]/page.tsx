import { requireMerchantPage } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { getMerchantShipmentDetail, listShipmentNdrs } from '@ecommerce/shipping';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ShipmentActions } from './shipment-actions';

export const dynamic = 'force-dynamic';

export default async function MerchantShipmentDetailPage({
  params,
}: {
  params: Promise<{ shipmentId: string }>;
}) {
  const { membership } = await requireMerchantPage();
  const { shipmentId } = await params;
  const db = getDb();

  const detail = await getMerchantShipmentDetail(db, membership.merchantId, shipmentId).catch(
    () => null,
  );
  if (!detail) {
    notFound();
  }

  const ndrs = await listShipmentNdrs(db, membership.merchantId, shipmentId);
  const { shipment, events } = detail;

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <div className="mb-6">
        <Link href="/dashboard/shipping" className="text-sm text-neutral-500 hover:underline">
          ← Back to Shipments
        </Link>
        <h1 className="mt-2 text-2xl font-bold">
          Shipment {shipment.awbCode ?? shipment.id.slice(0, 8)}
        </h1>
        <p className="text-sm text-neutral-600">
          Courier: {shipment.courierName ?? shipment.provider} · Status:{' '}
          <strong>{shipment.status}</strong>
        </p>
      </div>

      <div className="space-y-6">
        <section className="rounded-xl border border-neutral-200 bg-white p-6">
          <h2 className="mb-3 text-base font-semibold">Fulfillment Actions</h2>
          <ShipmentActions
            shipmentId={shipment.id}
            status={shipment.status}
            hasAwb={Boolean(shipment.awbCode)}
            labelUrl={shipment.labelUrl}
          />
        </section>

        {ndrs.length > 0 && (
          <section className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm">
            <h2 className="mb-2 text-base font-semibold text-amber-900">NDR Events</h2>
            <ul className="space-y-2">
              {ndrs.map((n) => (
                <li key={n.id}>
                  <strong>{n.reasonCode}</strong>: {n.reasonDescription} ({n.status}
                  {n.resolution ? ` · ${n.resolution}` : ''})
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="rounded-xl border border-neutral-200 bg-white p-6">
          <h2 className="mb-3 text-base font-semibold">Tracking Events ({events.length})</h2>
          {events.length === 0 ? (
            <p className="text-sm text-neutral-500">No tracking events recorded yet.</p>
          ) : (
            <ul className="divide-y divide-neutral-200 text-sm">
              {events.map((ev) => (
                <li key={ev.id} className="py-2">
                  <p className="font-medium">
                    {ev.status} — {ev.description}
                  </p>
                  <p className="text-xs text-neutral-500">
                    {ev.eventTimestamp.toISOString().slice(0, 19).replace('T', ' ')}
                    {ev.location ? ` · ${ev.location}` : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
