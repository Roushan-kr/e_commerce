import { MerchantShell } from '@/components/layout/merchant-shell';
import { ProductForm } from '@/components/product-form';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { requireMerchantPage } from '@/lib/auth';
import { getEnv } from '@ecommerce/config';
import { and, eq, getDb, products } from '@ecommerce/db';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ productId: string }>;
}) {
  const { session, membership } = await requireMerchantPage();
  const { productId } = await params;
  const env = getEnv();
  const db = getDb();

  const [product] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, productId), eq(products.merchantId, membership.merchantId)))
    .limit(1);

  if (!product) {
    notFound();
  }

  const storeUrl = `${env.DEFAULT_STORE_PROTOCOL}://${membership.merchantSlug}.${env.ROOT_DOMAIN}`;

  return (
    <MerchantShell user={session.user} membership={membership} storeUrl={storeUrl}>
      <PageHeader
        title={`Edit: ${product.title}`}
        description={`SKU: ${product.sku ?? '—'} · Slug: ${product.slug}`}
        breadcrumbs={[
          { label: 'Overview', href: '/dashboard' },
          { label: 'Products', href: '/dashboard/products' },
          { label: product.title },
        ]}
        actions={<StatusBadge status={product.status} />}
      />

      <div className="max-w-3xl">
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
      </div>
    </MerchantShell>
  );
}
