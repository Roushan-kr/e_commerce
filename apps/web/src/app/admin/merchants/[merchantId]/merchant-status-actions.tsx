'use client';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

export function MerchantStatusActions({
  merchantId,
  currentStatus,
}: {
  merchantId: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function updateStatus(status: 'APPROVED' | 'SUSPENDED' | 'UNDER_REVIEW') {
    setLoading(true);
    const res = await fetch(`/api/admin/merchants/${merchantId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    setLoading(false);

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      toast.error(data.message ?? 'Failed to update status');
      return;
    }

    toast.success(`Merchant status updated to ${status}`);
    router.refresh();
  }

  return (
    <div className="flex flex-wrap gap-3">
      {currentStatus !== 'APPROVED' && (
        <Button
          type="button"
          variant="success"
          disabled={loading}
          onClick={() => updateStatus('APPROVED')}
        >
          Approve Merchant
        </Button>
      )}
      {currentStatus !== 'SUSPENDED' && (
        <ConfirmDialog
          triggerLabel="Suspend Merchant"
          triggerVariant="destructive"
          title="Suspend Merchant Store?"
          description="Suspending this merchant immediately hides their storefront and prevents them from managing products or accepting orders."
          confirmLabel="Suspend Store"
          disabled={loading}
          onConfirm={() => updateStatus('SUSPENDED')}
        />
      )}
    </div>
  );
}
