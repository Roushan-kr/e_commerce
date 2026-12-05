'use client';

import type { MerchantOrderStatus } from '@ecommerce/db';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

const ALLOWED: Record<MerchantOrderStatus, MerchantOrderStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export function SuborderStatusActions({
  orderId,
  currentStatus,
}: {
  orderId: string;
  currentStatus: MerchantOrderStatus;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nextOptions = ALLOWED[currentStatus] ?? [];
  if (nextOptions.length === 0) {
    return <p className="text-sm text-neutral-500">No further status transitions available.</p>;
  }

  async function transition(status: MerchantOrderStatus) {
    setLoading(true);
    setError(null);
    const res = await fetch(`/api/dashboard/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      setError(data.message ?? 'Failed to update status');
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        {nextOptions.map((status) => (
          <button
            key={status}
            type="button"
            disabled={loading}
            onClick={() => transition(status)}
            className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium capitalize text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            Mark as {status}
          </button>
        ))}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
