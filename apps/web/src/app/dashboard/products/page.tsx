import { LogoutButton } from '@/components/logout-button';
import { requireMerchantPage } from '@/lib/auth';
import { formatInrFromPaise } from '@/lib/money';
import { count, desc, eq, getDb, products } from '@ecommerce/db';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 10;

export default async function MerchantProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { membership } = await requireMerchantPage();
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

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-6">
        <div>
          <Link href="/dashboard" className="text-sm text-neutral-500 hover:underline">
            ← Dashboard Overview
          </Link>
          <h1 className="mt-1 text-2xl font-bold">Products ({total})</h1>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard/products/new"
            className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
          >
            + New Product
          </Link>
          <LogoutButton redirectTo="/dashboard/login" />
        </div>
      </header>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-neutral-600">
          No products yet. Create your first product to get started.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-neutral-200 bg-neutral-50 text-xs uppercase text-neutral-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Stock</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {rows.map((p) => (
                <tr key={p.id} className="hover:bg-neutral-50">
                  <td className="px-4 py-3 font-medium">{p.title}</td>
                  <td className="px-4 py-3 text-neutral-600">{p.sku ?? '—'}</td>
                  <td className="px-4 py-3">{formatInrFromPaise(p.pricePaise)}</td>
                  <td className="px-4 py-3">{p.stockQuantity}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-medium uppercase">
                      {p.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/dashboard/products/${p.id}`}
                      className="font-medium text-neutral-900 hover:underline"
                    >
                      Edit
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-between text-sm">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link
                href={`/dashboard/products?page=${page - 1}`}
                className="rounded border border-neutral-300 bg-white px-3 py-1.5 hover:bg-neutral-100"
              >
                Previous
              </Link>
            )}
            {page < totalPages && (
              <Link
                href={`/dashboard/products?page=${page + 1}`}
                className="rounded border border-neutral-300 bg-white px-3 py-1.5 hover:bg-neutral-100"
              >
                Next
              </Link>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
