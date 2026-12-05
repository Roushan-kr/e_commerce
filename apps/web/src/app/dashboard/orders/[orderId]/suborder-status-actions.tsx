'use client';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import type { MerchantOrderStatus } from '@ecommerce/db';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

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

  const nextOptions = ALLOWED[currentStatus] ?? [];
  if (nextOptions.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">No further status transitions available.</p>
    );
  }

  async function transition(status: MerchantOrderStatus) {
    setLoading(true);
    const res = await fetch(`/api/dashboard/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      toast.error(data.message ?? 'Failed to update status');
      return;
    }
    toast.success(`Order marked as ${status}`);
    router.refresh();
  }

  return (
    <div className="flex flex-wrap gap-3">
      {nextOptions.map((status) =>
        status === 'cancelled' ? (
          <ConfirmDialog
            key={status}
            triggerLabel="Cancel Suborder"
            triggerVariant="destructive"
            title="Cancel this merchant suborder?"
            description="Cancelling this suborder cannot be undone from the dashboard."
            confirmLabel="Cancel Suborder"
            disabled={loading}
            onConfirm={() => transition(status)}
          />
        ) : (
          <Button
            key={status}
            type="button"
            disabled={loading}
            onClick={() => transition(status)}
            className="capitalize"
          >
            Mark as {status}
          </Button>
        ),
      )}
    </div>
  );
}
