import { MerchantShell } from '@/components/layout/merchant-shell';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { requireMerchantPage } from '@/lib/auth';
import { formatInrFromPaise } from '@/lib/money';
import { getEnv } from '@ecommerce/config';
import { count, desc, eq, getDb, products } from '@ecommerce/db';
import { Package, Plus } from 'lucide-react';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 10;

export default async function MerchantProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { session, membership } = await requireMerchantPage();
  const env = getEnv();
  const resolvedParams = await searchParams;
  const page = Math.max(1, Number.parseInt(resolvedParams.page ?? '1', 10) || 1);
  const offset = (page - 1) * PAGE_SIZE;

  const db = getDb();
  const [totalRow] = await db
    .select({ total: count() })
    .from(products)
    .where(eq(products.merchantId, membership.merchantId));

  const rows = await db
    .select()
    .from(products)
    .where(eq(products.merchantId, membership.merchantId))
    .orderBy(desc(products.createdAt))
    .limit(PAGE_SIZE)
    .offset(offset);

  const total = Number(totalRow?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const storeUrl = `${env.DEFAULT_STORE_PROTOCOL}://${membership.merchantSlug}.${env.ROOT_DOMAIN}`;

  return (
    <MerchantShell user={session.user} membership={membership} storeUrl={storeUrl}>
      <PageHeader
        title={`Products (${total})`}
        description="Manage your store catalogue, pricing, SKUs, and inventory stock."
        breadcrumbs={[{ label: 'Overview', href: '/dashboard' }, { label: 'Products' }]}
        actions={
          <Button asChild>
            <Link href="/dashboard/products/new">
              <Plus className="h-4 w-4" />
              New Product
            </Link>
          </Button>
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No products yet"
          description="Create your first product to start selling on your storefront and the central marketplace."
          action={
            <Button asChild>
              <Link href="/dashboard/products/new">Create Product</Link>
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead>Price</TableHead>
                <TableHead>Stock</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => {
                const available = Math.max(0, p.stockQuantity - p.reservedQuantity);
                return (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.title}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {p.sku ?? '—'}
                    </TableCell>
                    <TableCell className="tabular-nums font-medium">
                      {formatInrFromPaise(p.pricePaise)}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {available}
                      {p.reservedQuantity > 0 && (
                        <span className="ml-1 text-xs text-muted-foreground">
                          ({p.reservedQuantity} reserved)
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={p.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" asChild>
                        <Link href={`/dashboard/products/${p.id}`}>Edit</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}

      {totalPages > 1 && (
        <div className="mt-5 flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Button variant="outline" size="sm" asChild>
                <Link href={`/dashboard/products?page=${page - 1}`}>Previous</Link>
              </Button>
            )}
            {page < totalPages && (
              <Button variant="outline" size="sm" asChild>
                <Link href={`/dashboard/products?page=${page + 1}`}>Next</Link>
              </Button>
            )}
          </div>
        </div>
      )}
    </MerchantShell>
  );
}
