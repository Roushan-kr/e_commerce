'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function MockPaymentButtons({
  orderId,
  paymentStatus,
}: {
  orderId: string;
  paymentStatus: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (paymentStatus !== 'pending') {
    return null;
  }

  async function simulate(outcome: 'paid' | 'failed') {
    setLoading(true);
    setError(null);
    const res = await fetch(`/api/orders/${orderId}/mock-payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ outcome }),
    });
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      setError(data.message ?? 'Mock payment simulation failed');
      return;
    }
    router.refresh();
  }

  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-5">
      <p className="text-sm font-medium text-amber-900">
        Development Mock Payment — Inventory is currently reserved.
      </p>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={loading}
          onClick={() => simulate('paid')}
          className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
        >
          Simulate Payment Success
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={() => simulate('failed')}
          className="rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50"
        >
          Simulate Payment Failure
        </button>
      </div>
    </div>
  );
}
