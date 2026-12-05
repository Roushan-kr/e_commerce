'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

export function PickupAddressForm() {
  const router = useRouter();
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [isDefault, setIsDefault] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const res = await fetch('/api/dashboard/pickup-addresses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contactName,
        contactPhone,
        addressLine1,
        city,
        state,
        postalCode,
        isDefault,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(data.message ?? 'Failed to add pickup address');
      return;
    }
    setContactName('');
    setContactPhone('');
    setAddressLine1('');
    setCity('');
    setState('');
    setPostalCode('');
    toast.success('Pickup address added');
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Add Pickup Address</CardTitle>
        <CardDescription>Warehouses or dispatch hubs used for courier pickup</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
              {error}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pa-name">Contact Name</Label>
              <Input
                id="pa-name"
                required
                placeholder="Main Warehouse"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pa-phone">Contact Phone</Label>
              <Input
                id="pa-phone"
                required
                placeholder="9876543210"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pa-line1">Address Line 1</Label>
            <Input
              id="pa-line1"
              required
              placeholder="Plot 12, Industrial Area"
              value={addressLine1}
              onChange={(e) => setAddressLine1(e.target.value)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="pa-city">City</Label>
              <Input
                id="pa-city"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pa-state">State</Label>
              <Input
                id="pa-state"
                required
                value={state}
                onChange={(e) => setState(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pa-pin">PIN Code</Label>
              <Input
                id="pa-pin"
                required
                placeholder="560100"
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
            />
            Set as default pickup address
          </label>
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Add Pickup Address'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
