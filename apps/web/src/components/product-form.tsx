'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { parseRupeesToPaise } from '@/lib/money';
import { Trash2, Upload } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

interface ProductFormProps {
  mode: 'create' | 'edit';
  initialData?: {
    id: string;
    title: string;
    slug: string;
    sku: string;
    description: string;
    pricePaise: number;
    compareAtPricePaise: number | null;
    stockQuantity: number;
    status: 'draft' | 'active' | 'archived';
    images: string[];
  };
}

export function ProductForm({ mode, initialData }: ProductFormProps) {
  const router = useRouter();
  const [title, setTitle] = useState(initialData?.title ?? '');
  const [slug, setSlug] = useState(initialData?.slug ?? '');
  const [sku, setSku] = useState(initialData?.sku ?? '');
  const [description, setDescription] = useState(initialData?.description ?? '');
  const [priceInr, setPriceInr] = useState(
    initialData ? (initialData.pricePaise / 100).toFixed(2) : '',
  );
  const [compareAtInr, setCompareAtInr] = useState(
    initialData?.compareAtPricePaise != null
      ? (initialData.compareAtPricePaise / 100).toFixed(2)
      : '',
  );
  const [stockQuantity, setStockQuantity] = useState(
    initialData ? String(initialData.stockQuantity) : '0',
  );
  const [status, setStatus] = useState<'draft' | 'active' | 'archived'>(
    initialData?.status ?? 'draft',
  );
  const [images, setImages] = useState<string[]>(initialData?.images ?? []);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/dashboard/uploads', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message ?? 'Image upload failed');
      } else if (data.url) {
        setImages((prev) => [...prev, data.url]);
        toast.success('Image uploaded');
      }
    } catch {
      setError('Failed to upload image');
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const pricePaise = parseRupeesToPaise(priceInr);
    if (pricePaise === null) {
      setError('Enter a valid non-negative price (up to 2 decimal places)');
      return;
    }

    let compareAtPricePaise: number | null = null;
    if (compareAtInr.trim() !== '') {
      compareAtPricePaise = parseRupeesToPaise(compareAtInr);
      if (compareAtPricePaise === null) {
        setError('Enter a valid non-negative compare-at price');
        return;
      }
    }

    const stock = Number.parseInt(stockQuantity, 10);
    if (Number.isNaN(stock) || stock < 0) {
      setError('Stock quantity must be a non-negative integer');
      return;
    }

    setSaving(true);
    try {
      const endpoint =
        mode === 'create'
          ? '/api/dashboard/products'
          : `/api/dashboard/products/${initialData?.id}`;
      const method = mode === 'create' ? 'POST' : 'PATCH';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          slug,
          sku,
          description,
          pricePaise,
          compareAtPricePaise,
          stockQuantity: stock,
          status,
          images,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message ?? 'Failed to save product');
        setSaving(false);
        return;
      }

      toast.success(mode === 'create' ? 'Product created' : 'Product updated');
      router.push('/dashboard/products');
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{mode === 'create' ? 'Product Information' : 'Edit Product Details'}</CardTitle>
        <CardDescription>
          Prices are converted to integer paise on save. SKU and slug must be unique within your
          store.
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
              <Label htmlFor="title">Product Name *</Label>
              <Input
                id="title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Wireless Mechanical Keyboard"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="slug">URL Slug *</Label>
              <Input
                id="slug"
                required
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase())}
                placeholder="wireless-mechanical-keyboard"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="sku">SKU *</Label>
              <Input
                id="sku"
                required
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="SKU-001"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="priceInr">Price (INR) *</Label>
              <Input
                id="priceInr"
                required
                value={priceInr}
                onChange={(e) => setPriceInr(e.target.value)}
                placeholder="499.00"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="compareAtInr">Compare-at Price (INR)</Label>
              <Input
                id="compareAtInr"
                value={compareAtInr}
                onChange={(e) => setCompareAtInr(e.target.value)}
                placeholder="699.00"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="stockQuantity">Stock Quantity *</Label>
              <Input
                id="stockQuantity"
                type="number"
                min={0}
                required
                value={stockQuantity}
                onChange={(e) => setStockQuantity(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="status">Status</Label>
              <Select
                id="status"
                value={status}
                onChange={(e) => setStatus(e.target.value as 'draft' | 'active' | 'archived')}
              >
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe key features, materials, and specifications..."
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="product-image">Product Images</Label>
            <label
              htmlFor="product-image"
              className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/30 px-4 py-5 text-sm text-muted-foreground transition-colors hover:bg-muted/60"
            >
              <Upload className="h-4 w-4" />
              <span>{uploading ? 'Uploading image...' : 'Click to upload JPEG, PNG, or WebP (max 5MB)'}</span>
              <input
                id="product-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageUpload}
                disabled={uploading}
                className="sr-only"
              />
            </label>
            {images.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-3">
                {images.map((url) => (
                  <div key={url} className="group relative rounded-lg border border-border p-1">
                    <img src={url} alt="Product" className="h-20 w-20 rounded object-cover" />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((item) => item !== url))}
                      aria-label="Remove image"
                      className="mt-1 flex w-full items-center justify-center gap-1 text-xs text-destructive hover:underline"
                    >
                      <Trash2 className="h-3 w-3" />
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
            <Button type="button" variant="outline" asChild>
              <Link href="/dashboard/products">Cancel</Link>
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : mode === 'create' ? 'Create Product' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
