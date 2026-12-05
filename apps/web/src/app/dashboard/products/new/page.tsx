import { ProductForm } from '@/components/product-form';
import { requireMerchantPage } from '@/lib/auth';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function NewProductPage() {
  const { membership } = await requireMerchantPage();

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <div className="mb-6">
        <Link href="/dashboard/products" className="text-sm text-neutral-500 hover:underline">
          ← Back to Products
        </Link>
        <h1 className="mt-2 text-2xl font-bold">New Product</h1>
      </div>

      {membership.merchantStatus !== 'APPROVED' ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm text-amber-900">
          Your store must be approved before creating products.
        </div>
      ) : (
        <ProductForm mode="create" />
      )}
    </main>
  );
}
