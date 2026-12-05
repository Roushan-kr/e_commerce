import { requireAdminPage } from '@/lib/auth';
import { getEnv } from '@ecommerce/config';
import Link from 'next/link';
import { NewMerchantForm } from './new-merchant-form';

export const dynamic = 'force-dynamic';

export default async function NewMerchantPage() {
  await requireAdminPage();
  const env = getEnv();

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <div className="mb-6">
        <Link href="/admin/merchants" className="text-sm text-neutral-500 hover:underline">
          ← Back to Merchants
        </Link>
        <h1 className="mt-2 text-2xl font-bold">Onboard New Merchant</h1>
      </div>

      <NewMerchantForm rootDomain={env.ROOT_DOMAIN} />
    </main>
  );
}
