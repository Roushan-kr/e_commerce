import { requireMerchantPage } from '@/lib/auth';
import { eq, getDb, merchants } from '@ecommerce/db';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SettingsForm } from './settings-form';

export const dynamic = 'force-dynamic';

export default async function MerchantSettingsPage() {
  const { membership } = await requireMerchantPage();
  const db = getDb();

  const [merchant] = await db
    .select()
    .from(merchants)
    .where(eq(merchants.id, membership.merchantId))
    .limit(1);

  if (!merchant) {
    notFound();
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <div className="mb-6">
        <Link href="/dashboard" className="text-sm text-neutral-500 hover:underline">
          ← Back to Dashboard
        </Link>
        <h1 className="mt-2 text-2xl font-bold">Store Settings</h1>
      </div>

      <SettingsForm
        initial={{
          name: merchant.name,
          description: merchant.description ?? '',
          contactEmail: merchant.contactEmail ?? '',
          contactPhone: merchant.contactPhone ?? '',
          brandPrimaryColor: merchant.brandPrimaryColor,
        }}
      />
    </main>
  );
}
