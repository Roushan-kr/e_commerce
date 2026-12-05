'use client';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Download } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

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

  async function callAction(path: string, successMessage: string, body?: Record<string, unknown>) {
    setLoading(true);
    const res = await fetch(`/api/dashboard/shipping/${shipmentId}/${path}`, {
      method: 'POST',
      ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      toast.error(data.message ?? 'Action failed');
      return;
    }
    toast.success(successMessage);
    router.refresh();
  }

  return (
    <div className="flex flex-wrap gap-3">
      {!hasAwb && status === 'shipment_created' && (
        <Button
          type="button"
          disabled={loading}
          onClick={() => callAction('awb', 'AWB & label generated')}
        >
          Generate AWB &amp; Label
        </Button>
      )}
      {status === 'awb_assigned' && (
        <Button
          type="button"
          disabled={loading}
          onClick={() => callAction('pickup', 'Pickup scheduled')}
        >
          Schedule Pickup
        </Button>
      )}
      {labelUrl && (
        <Button variant="outline" asChild>
          <a href={labelUrl} target="_blank" rel="noreferrer">
            <Download className="h-4 w-4" />
            Download Label
          </a>
        </Button>
      )}
      {['shipment_created', 'awb_assigned', 'pickup_scheduled'].includes(status) && (
        <ConfirmDialog
          triggerLabel="Cancel Shipment"
          triggerVariant="destructive"
          title="Cancel this shipment?"
          description="This cancels the shipment with the carrier and cannot be reversed."
          confirmLabel="Cancel Shipment"
          disabled={loading}
          onConfirm={() => callAction('cancel', 'Shipment cancelled')}
        />
      )}
    </div>
  );
}
