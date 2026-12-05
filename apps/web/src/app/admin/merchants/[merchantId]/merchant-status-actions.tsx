'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function MerchantStatusActions({
  merchantId,
  currentStatus,
}: {
  merchantId: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function updateStatus(status: 'APPROVED' | 'SUSPENDED' | 'UNDER_REVIEW') {
    setLoading(true);
    setMessage(null);

    const res = await fetch(`/api/admin/merchants/${merchantId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });

    setLoading(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setMessage(data.message ?? 'Failed to update status');
      return;
    }

    setMessage(`Merchant status updated to ${status}.`);
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        {currentStatus !== 'APPROVED' && (
          <button
            type="button"
            disabled={loading}
            onClick={() => updateStatus('APPROVED')}
            className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            Approve Merchant
          </button>
        )}
        {currentStatus !== 'SUSPENDED' && (
          <button
            type="button"
            disabled={loading}
            onClick={() => updateStatus('SUSPENDED')}
            className="rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50"
          >
            Suspend Merchant
          </button>
        )}
      </div>
      {message && <p className="text-sm text-neutral-700">{message}</p>}
    </div>
  );
}
