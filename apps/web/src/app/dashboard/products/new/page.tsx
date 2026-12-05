import { MerchantShell } from '@/components/layout/merchant-shell';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { ProductForm } from '@/components/product-form';
import { requireMerchantPage } from '@/lib/auth';
import { getEnv } from '@ecommerce/config';

export const dynamic = 'force-dynamic';

export default async function NewProductPage() {
  const { session, membership } = await requireMerchantPage();
  const env = getEnv();
  const storeUrl = `${env.DEFAULT_STORE_PROTOCOL}://${membership.merchantSlug}.${env.ROOT_DOMAIN}`;

  return (
    <MerchantShell user={session.user} membership={membership} storeUrl={storeUrl}>
      <PageHeader
        title="New Product"
        description="Add a new item to your merchant catalogue."
        breadcrumbs={[
          { label: 'Overview', href: '/dashboard' },
          { label: 'Products', href: '/dashboard/products' },
          { label: 'New Product' },
        ]}
      />

      <div className="max-w-3xl">
        {membership.merchantStatus !== 'APPROVED' ? (
          <Card className="border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30">
            <CardContent className="p-6 text-sm text-amber-900 dark:text-amber-200">
              Your store must be approved before creating products.
            </CardContent>
          </Card>
        ) : (
          <ProductForm mode="create" />
        )}
      </div>
    </MerchantShell>
  );
}
