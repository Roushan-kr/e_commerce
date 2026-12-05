'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { formatInrFromPaise } from '@/lib/money';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

interface PickupAddr {
  id: string;
  contactName: string;
  city: string;
  postalCode: string;
}

interface Quote {
  id: string;
  courierCode: string;
  courierName: string;
  shippingCostPaise: number;
  estimatedDeliveryDays: number;
}

export function CreateShipmentForm({
  orderId,
  addresses,
}: {
  orderId: string;
  addresses: PickupAddr[];
}) {
  const router = useRouter();
  const [pickupAddressId, setPickupAddressId] = useState(addresses[0]?.id ?? '');
  const [lengthCm, setLengthCm] = useState('20');
  const [breadthCm, setBreadthCm] = useState('15');
  const [heightCm, setHeightCm] = useState('10');
  const [weightGrams, setWeightGrams] = useState('500');
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [selectedQuoteId, setSelectedQuoteId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (addresses.length === 0) {
    return (
      <Card className="border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30">
        <CardContent className="flex items-center justify-between gap-4 p-6 text-sm text-amber-900 dark:text-amber-200">
          <span>Please add a pickup address before creating a shipment.</span>
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/settings/pickup-addresses">Add Pickup Address</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  async function fetchRates() {
    setLoading(true);
    setError(null);
    const res = await fetch(`/api/dashboard/orders/${orderId}/shipping/rates`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pickupAddressId,
        lengthCm: Number(lengthCm),
        breadthCm: Number(breadthCm),
        heightCm: Number(heightCm),
        weightGrams: Number(weightGrams),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      setError(data.message ?? 'Failed to fetch rates');
      return;
    }
    setQuotes(data.quotes ?? []);
    if (data.quotes?.[0]) setSelectedQuoteId(data.quotes[0].id);
    toast.success('Shipping rates calculated');
  }

  async function createShipment(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await fetch(`/api/dashboard/orders/${orderId}/shipping/shipments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pickupAddressId,
        quoteId: selectedQuoteId || undefined,
        lengthCm: Number(lengthCm),
        breadthCm: Number(breadthCm),
        heightCm: Number(heightCm),
        weightGrams: Number(weightGrams),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      setError(data.message ?? 'Failed to create shipment');
      return;
    }
    toast.success('Shipment created');
    router.push(`/dashboard/shipping/${data.shipment.id}`);
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Package &amp; Courier Selection</CardTitle>
        <CardDescription>Enter package dimensions to calculate live shipping rates</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={createShipment} className="space-y-5">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="pickupAddress">Pickup Address</Label>
            <Select
              id="pickupAddress"
              value={pickupAddressId}
              onChange={(e) => setPickupAddressId(e.target.value)}
            >
              {addresses.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.contactName} — {a.city} ({a.postalCode})
                </option>
              ))}
            </Select>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="lengthCm">Length (cm)</Label>
              <Input
                id="lengthCm"
                type="number"
                min={1}
                value={lengthCm}
                onChange={(e) => setLengthCm(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="breadthCm">Breadth (cm)</Label>
              <Input
                id="breadthCm"
                type="number"
                min={1}
                value={breadthCm}
                onChange={(e) => setBreadthCm(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="heightCm">Height (cm)</Label>
              <Input
                id="heightCm"
                type="number"
                min={1}
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="weightGrams">Weight (g)</Label>
              <Input
                id="weightGrams"
                type="number"
                min={1}
                value={weightGrams}
                onChange={(e) => setWeightGrams(e.target.value)}
              />
            </div>
          </div>

          <Button type="button" variant="outline" disabled={loading} onClick={fetchRates}>
            Calculate Shipping Rates
          </Button>

          {quotes.length > 0 && (
            <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-4 text-sm">
              <p className="font-medium">Select Courier Option:</p>
              {quotes.map((q) => (
                <label
                  key={q.id}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-md p-2 hover:bg-accent"
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="quote"
                      checked={selectedQuoteId === q.id}
                      onChange={() => setSelectedQuoteId(q.id)}
                    />
                    <span>
                      {q.courierName}{' '}
                      <span className="text-muted-foreground">(~{q.estimatedDeliveryDays} days)</span>
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums">
                    {formatInrFromPaise(q.shippingCostPaise)}
                  </span>
                </label>
              ))}
            </div>
          )}

          <Button type="submit" disabled={loading} className="w-full">
            {loading ? 'Processing...' : 'Create Shipment'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
