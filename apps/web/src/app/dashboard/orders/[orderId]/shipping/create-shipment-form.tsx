'use client';

import { formatInrFromPaise } from '@/lib/money';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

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
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm text-amber-900">
        Please add a pickup address in Store Settings before creating a shipment.
      </div>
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
    router.push(`/dashboard/shipping/${data.shipment.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={createShipment} className="space-y-4 rounded-xl border border-neutral-200 bg-white p-6">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-neutral-700">Pickup Address</label>
        <select
          value={pickupAddressId}
          onChange={(e) => setPickupAddressId(e.target.value)}
          className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
        >
          {addresses.map((a) => (
            <option key={a.id} value={a.id}>
              {a.contactName} — {a.city} ({a.postalCode})
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <div>
          <label className="block text-xs text-neutral-600">Length (cm)</label>
          <input
            type="number"
            min={1}
            value={lengthCm}
            onChange={(e) => setLengthCm(e.target.value)}
            className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs text-neutral-600">Breadth (cm)</label>
          <input
            type="number"
            min={1}
            value={breadthCm}
            onChange={(e) => setBreadthCm(e.target.value)}
            className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs text-neutral-600">Height (cm)</label>
          <input
            type="number"
            min={1}
            value={heightCm}
            onChange={(e) => setHeightCm(e.target.value)}
            className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs text-neutral-600">Weight (g)</label>
          <input
            type="number"
            min={1}
            value={weightGrams}
            onChange={(e) => setWeightGrams(e.target.value)}
            className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      <button
        type="button"
        disabled={loading}
        onClick={fetchRates}
        className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-100"
      >
        Calculate Shipping Rates
      </button>

      {quotes.length > 0 && (
        <div className="space-y-2 rounded-lg border border-neutral-200 p-4 text-sm">
          <p className="font-medium">Select Courier Option:</p>
          {quotes.map((q) => (
            <label key={q.id} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <input
                  type="radio"
                  name="quote"
                  checked={selectedQuoteId === q.id}
                  onChange={() => setSelectedQuoteId(q.id)}
                />
                {q.courierName} (~{q.estimatedDeliveryDays} days)
              </span>
              <span className="font-semibold">{formatInrFromPaise(q.shippingCostPaise)}</span>
            </label>
          ))}
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
      >
        {loading ? 'Processing...' : 'Create Shipment'}
      </button>
    </form>
  );
}
