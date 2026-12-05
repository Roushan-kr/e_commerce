'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

export function NewMerchantForm({ rootDomain }: { rootDomain: string }) {
  const router = useRouter();
  const [storeName, setStoreName] = useState('');
  const [slug, setSlug] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [initialPassword, setInitialPassword] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [commissionBps, setCommissionBps] = useState('1000');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/admin/merchants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeName,
          slug,
          ownerName,
          ownerEmail,
          initialPassword,
          contactEmail,
          contactPhone,
          commissionBps: Number(commissionBps),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message ?? 'Failed to create merchant');
        setLoading(false);
        return;
      }

      toast.success('Merchant onboarded (pending approval)');
      router.push(`/admin/merchants/${data.merchant.id}`);
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Store & Owner Details</CardTitle>
        <CardDescription>
          New merchants default to UNDER_REVIEW (pending) until explicitly approved.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="storeName">Store Name *</Label>
              <Input
                id="storeName"
                required
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="Acme Crafts"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="slug">Store Slug *</Label>
              <Input
                id="slug"
                required
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase())}
                placeholder="acmecrafts"
              />
              <p className="text-xs text-muted-foreground">
                URL: {slug || 'slug'}.{rootDomain}
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ownerName">Owner Name *</Label>
              <Input
                id="ownerName"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ownerEmail">Owner Email *</Label>
              <Input
                id="ownerEmail"
                type="email"
                required
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="initialPassword">Initial Password * (min 8 chars)</Label>
              <Input
                id="initialPassword"
                type="password"
                required
                minLength={8}
                value={initialPassword}
                onChange={(e) => setInitialPassword(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="commissionBps">Commission (bps, 1000 = 10%)</Label>
              <Input
                id="commissionBps"
                type="number"
                min={0}
                max={5000}
                required
                value={commissionBps}
                onChange={(e) => setCommissionBps(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="contactEmail">Contact Email</Label>
              <Input
                id="contactEmail"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="contactPhone">Contact Phone</Label>
              <Input
                id="contactPhone"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
            <Button type="button" variant="outline" asChild>
              <Link href="/admin/merchants">Cancel</Link>
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? 'Creating Merchant...' : 'Create Merchant'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
