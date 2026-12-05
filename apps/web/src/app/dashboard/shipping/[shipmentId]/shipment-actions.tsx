'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function ShipmentActions({
  shipmentId,
  status,
  hasAwb,
  labelUrl,
}: {
  shipmentId: string;
  status: string;
  hasAwb: boolean;
  labelUrl: string | null;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function callAction(path: string, body?: Record<string, unknown>) {
    setLoading(true);
    setError(null);
    const res = await fetch(`/api/dashboard/shipping/${shipmentId}/${path}`, {
      method: 'POST',
      ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      setError(data.message ?? 'Action failed');
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap gap-3">
        {!hasAwb && status === 'shipment_created' && (
          <button
            type="button"
            disabled={loading}
            onClick={() => callAction('awb')}
            className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
          >
            Generate AWB & Label
          </button>
        )}
        {status === 'awb_assigned' && (
          <button
            type="button"
            disabled={loading}
            onClick={() => callAction('pickup')}
            className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
          >
            Schedule Pickup
          </button>
        )}
        {labelUrl && (
          <a
            href={labelUrl}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-100"
          >
            Download Label
          </a>
        )}
        {['shipment_created', 'awb_assigned', 'pickup_scheduled'].includes(status) && (
          <button
            type="button"
            disabled={loading}
            onClick={() => callAction('cancel')}
            className="rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800"
          >
            Cancel Shipment
          </button>
        )}
      </div>
    </div>
  );
}
