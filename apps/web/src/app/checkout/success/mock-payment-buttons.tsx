'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { AlertCircle, CheckCircle2, XCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

export function MockPaymentButtons({
  orderId,
  paymentStatus,
}: {
  orderId: string;
  paymentStatus: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  if (paymentStatus !== 'pending') {
    return null;
  }

  async function simulate(outcome: 'paid' | 'failed') {
    setLoading(true);
    const res = await fetch(`/api/orders/${orderId}/mock-payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ outcome }),
    });
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      toast.error(data.message ?? 'Mock payment simulation failed');
      return;
    }
    toast.success(outcome === 'paid' ? 'Payment confirmed' : 'Payment marked failed');
    router.refresh();
  }

  return (
    <Card className="border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30">
      <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3 text-sm text-amber-900 dark:text-amber-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Development Mock Payment</p>
            <p className="text-xs opacity-90">
              Inventory is currently reserved. Simulate payment settlement or failure below.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="success"
            size="sm"
            disabled={loading}
            onClick={() => simulate('paid')}
          >
            <CheckCircle2 className="h-4 w-4" />
            Simulate Success
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={loading}
            onClick={() => simulate('failed')}
          >
            <XCircle className="h-4 w-4" />
            Simulate Failure
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
