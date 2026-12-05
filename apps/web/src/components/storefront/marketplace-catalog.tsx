'use client';

import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { formatInrFromPaise } from '@/lib/money';
import { Package, Search } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';

export interface CatalogProductItem {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  pricePaise: number;
  compareAtPricePaise: number | null;
  availableStock: number;
  image: string | null;
  merchant?: {
    id: string;
    name: string;
    slug: string;
    brandPrimaryColor: string;
  };
}

export function MarketplaceCatalog({
  items,
  showMerchantFilter = false,
}: {
  items: CatalogProductItem[];
  showMerchantFilter?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [selectedMerchant, setSelectedMerchant] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'price-asc' | 'price-desc'>('newest');

  const merchants = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const item of items) {
      if (item.merchant && !map.has(item.merchant.id)) {
        map.set(item.merchant.id, { id: item.merchant.id, name: item.merchant.name });
      }
    }
    return Array.from(map.values());
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter((item) => {
      if (selectedMerchant !== 'all' && item.merchant?.id !== selectedMerchant) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.description ?? '').toLowerCase().includes(q) ||
        (item.merchant?.name ?? '').toLowerCase().includes(q)
      );
    });

    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => a.pricePaise - b.pricePaise);
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => b.pricePaise - a.pricePaise);
    }
    return list;
  }, [items, query, selectedMerchant, sortBy]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products..."
            className="pl-9"
            aria-label="Search products"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showMerchantFilter && merchants.length > 1 && (
            <Select
              value={selectedMerchant}
              onChange={(e) => setSelectedMerchant(e.target.value)}
              aria-label="Filter by merchant"
              className="w-44"
            >
              <option value="all">All Merchants</option>
              {merchants.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          )}

          <Select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'price-asc' | 'price-desc')}
            aria-label="Sort products"
            className="w-44"
          >
            <option value="newest">Sort: Featured</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </Select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No matching products"
          description="Try adjusting your search query or merchant filter."
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const hasDiscount =
              item.compareAtPricePaise != null && item.compareAtPricePaise > item.pricePaise;
            const discountPct = hasDiscount
              ? Math.round(
                  ((item.compareAtPricePaise! - item.pricePaise) / item.compareAtPricePaise!) * 100,
                )
              : 0;

            return (
              <Link key={item.id} href={`/products/${item.slug}`} className="group block">
                <Card className="h-full overflow-hidden transition-all group-hover:border-foreground/30 group-hover:shadow-md">
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted/50">
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground/40">
                        <Package className="h-10 w-10" />
                      </div>
                    )}
                    {hasDiscount && (
                      <Badge variant="destructive" className="absolute top-3 left-3">
                        {discountPct}% OFF
                      </Badge>
                    )}
                    {item.availableStock <= 0 && (
                      <Badge variant="secondary" className="absolute top-3 right-3">
                        Out of stock
                      </Badge>
                    )}
                  </div>

                  <CardContent className="flex flex-col justify-between p-5">
                    <div>
                      {item.merchant && (
                        <span
                          className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium text-white"
                          style={{ backgroundColor: item.merchant.brandPrimaryColor }}
                        >
                          {item.merchant.name}
                        </span>
                      )}
                      <h3 className="mt-2.5 text-base font-semibold leading-snug group-hover:underline">
                        {item.title}
                      </h3>
                      {item.description && (
                        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                          {item.description}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 flex items-baseline justify-between gap-2 border-t border-border pt-3">
                      <div className="flex items-baseline gap-2">
                        <span className="text-base font-bold tabular-nums">
                          {formatInrFromPaise(item.pricePaise)}
                        </span>
                        {hasDiscount && (
                          <span className="text-xs text-muted-foreground line-through tabular-nums">
                            {formatInrFromPaise(item.compareAtPricePaise!)}
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {item.availableStock > 0 ? `${item.availableStock} left` : 'Unavailable'}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
