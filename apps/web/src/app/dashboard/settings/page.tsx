import { MerchantShell } from '@/components/layout/merchant-shell';
import { PageHeader } from '@/components/shared/page-header';
import { requireMerchantPage } from '@/lib/auth';
import { getEnv } from '@ecommerce/config';
import { eq, getDb, merchants } from '@ecommerce/db';
import { notFound } from 'next/navigation';
import { SettingsForm } from './settings-form';

export const dynamic = 'force-dynamic';

export default async function MerchantSettingsPage() {
  const { session, membership } = await requireMerchantPage();
  const env = getEnv();
  const db = getDb();

  const [merchant] = await db
    .select()
    .from(merchants)
    .where(eq(merchants.id, membership.merchantId))
    .limit(1);

  if (!merchant) {
    notFound();
  }

  const storeUrl = `${env.DEFAULT_STORE_PROTOCOL}://${membership.merchantSlug}.${env.ROOT_DOMAIN}`;

  return (
    <MerchantShell user={session.user} membership={membership} storeUrl={storeUrl}>
      <PageHeader
        title="Store Settings"
        description="Update your storefront profile, contact information, and brand color."
        breadcrumbs={[{ label: 'Overview', href: '/dashboard' }, { label: 'Store Settings' }]}
      />
      <div className="max-w-3xl">
        <SettingsForm
          initial={{
            name: merchant.name,
            description: merchant.description ?? '',
            contactEmail: merchant.contactEmail ?? '',
            contactPhone: merchant.contactPhone ?? '',
            brandPrimaryColor: merchant.brandPrimaryColor,
          }}
        />
      </div>
    </MerchantShell>
  );
}
