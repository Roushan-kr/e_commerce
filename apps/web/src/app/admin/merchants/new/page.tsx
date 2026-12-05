import { AdminShell } from '@/components/layout/admin-shell';
import { PageHeader } from '@/components/shared/page-header';
import { requireAdminPage } from '@/lib/auth';
import { getEnv } from '@ecommerce/config';
import { NewMerchantForm } from './new-merchant-form';

export const dynamic = 'force-dynamic';

export default async function NewMerchantPage() {
  const session = await requireAdminPage();
  const env = getEnv();

  return (
    <AdminShell user={session.user}>
      <PageHeader
        title="Onboard New Merchant"
        description="Provision a store, subdomain mapping, and initial merchant owner account."
        breadcrumbs={[
          { label: 'Overview', href: '/admin' },
          { label: 'Merchants', href: '/admin/merchants' },
          { label: 'New Merchant' },
        ]}
      />
      <div className="max-w-3xl">
        <NewMerchantForm rootDomain={env.ROOT_DOMAIN} />
      </div>
    </AdminShell>
  );
}
