import { ProductForm } from '@/components/product-form';
import { requireMerchantPage } from '@/lib/auth';
import { and, eq, getDb, products } from '@ecommerce/db';
import Link from 'next/link';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ productId: string }>;
}) {
  const { membership } = await requireMerchantPage();
  const { productId } = await params;
  const db = getDb();

  const [product] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, productId), eq(products.merchantId, membership.merchantId)))
    .limit(1);

  if (!product) {
    notFound();
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <div className="mb-6">
        <Link href="/dashboard/products" className="text-sm text-neutral-500 hover:underline">
          ← Back to Products
        </Link>
        <h1 className="mt-2 text-2xl font-bold">Edit Product: {product.title}</h1>
      </div>

      <ProductForm
        mode="edit"
        initialData={{
          id: product.id,
          title: product.title,
          slug: product.slug,
          sku: product.sku ?? '',
          description: product.description ?? '',
          pricePaise: product.pricePaise,
          compareAtPricePaise: product.compareAtPricePaise,
          stockQuantity: product.stockQuantity,
          status: product.status,
          images: product.images,
        }}
      />
    </main>
  );
}
