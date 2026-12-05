'use client';

import { parseRupeesToPaise } from '@/lib/money';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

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

      router.push('/dashboard/products');
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 rounded-xl border border-neutral-200 bg-white p-6">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-sm font-medium text-neutral-700">Product Name *</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-neutral-700">Slug *</label>
          <input
            type="text"
            required
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase())}
            className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            placeholder="my-product-slug"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="block text-sm font-medium text-neutral-700">SKU *</label>
          <input
            type="text"
            required
            value={sku}
            onChange={(e) => setSku(e.target.value)}
            className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            placeholder="SKU-001"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-neutral-700">Price (INR) *</label>
          <input
            type="text"
            required
            value={priceInr}
            onChange={(e) => setPriceInr(e.target.value)}
            className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            placeholder="499.00"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-neutral-700">
            Compare-at Price (INR)
          </label>
          <input
            type="text"
            value={compareAtInr}
            onChange={(e) => setCompareAtInr(e.target.value)}
            className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            placeholder="699.00"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-sm font-medium text-neutral-700">Stock Quantity *</label>
          <input
            type="number"
            min={0}
            required
            value={stockQuantity}
            onChange={(e) => setStockQuantity(e.target.value)}
            className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-neutral-700">Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as 'draft' | 'active' | 'archived')}
            className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          >
            <option value="draft">Draft</option>
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </select>
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-neutral-700">Description</label>
        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-neutral-700">Product Images</label>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleImageUpload}
          disabled={uploading}
          className="mt-1 block text-sm text-neutral-600"
        />
        {uploading && <p className="mt-1 text-xs text-neutral-500">Uploading...</p>}
        {images.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-3">
            {images.map((url) => (
              <div key={url} className="relative rounded-lg border border-neutral-200 p-1">
                <img src={url} alt="Product" className="h-16 w-16 rounded object-cover" />
                <button
                  type="button"
                  onClick={() => setImages((prev) => prev.filter((item) => item !== url))}
                  className="mt-1 block w-full text-center text-xs text-red-600 hover:underline"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <button
        type="submit"
        disabled={saving}
        className="rounded-lg bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
      >
        {saving ? 'Saving...' : mode === 'create' ? 'Create Product' : 'Save Changes'}
      </button>
    </form>
  );
}
