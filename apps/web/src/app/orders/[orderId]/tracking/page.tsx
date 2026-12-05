import { getServerCartIdentity } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { getOrderTrackingForCustomer } from '@ecommerce/shipping';
import Link from 'next/link';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function CustomerOrderTrackingPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  const identity = await getServerCartIdentity();
  const tracking = await getOrderTrackingForCustomer(getDb(), orderId, identity).catch(
    () => null,
  );

  if (!tracking) {
    notFound();
  }

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <div className="mb-6">
        <Link href={`/orders/${orderId}`} className="text-sm text-neutral-500 hover:underline">
          ← Back to Order {tracking.orderNumber}
        </Link>
        <h1 className="mt-2 text-2xl font-bold">Shipment Tracking</h1>
      </div>

      <div className="space-y-6">
        {tracking.merchantShipments.map((ms) => (
          <section
            key={ms.merchantOrderId}
            className="rounded-xl border border-neutral-200 bg-white p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 pb-3">
              <div>
                <h2 className="font-semibold">{ms.merchantName}</h2>
                <p className="text-xs text-neutral-500">Suborder: {ms.merchantOrderNumber}</p>
              </div>
              {ms.shipment ? (
                <span className="rounded-full bg-neutral-100 px-3 py-1 text-xs font-medium uppercase">
                  {ms.shipment.status}
                </span>
              ) : (
                <span className="text-xs text-neutral-500">Not shipped yet</span>
              )}
            </div>

            {ms.shipment && (
              <div className="mt-4 space-y-3 text-sm">
                <p className="text-neutral-600">
                  Courier: <strong>{ms.shipment.courierName ?? '—'}</strong> · AWB:{' '}
                  <code>{ms.shipment.awbCode ?? 'Pending'}</code>
                </p>

                {ms.shipment.events.length === 0 ? (
                  <p className="text-neutral-500">Awaiting carrier scan events.</p>
                ) : (
                  <ul className="space-y-2 border-l-2 border-neutral-200 pl-4">
                    {ms.shipment.events.map((ev) => (
                      <li key={ev.id}>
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
              </div>
            )}
          </section>
        ))}
      </div>
    </main>
  );
}
