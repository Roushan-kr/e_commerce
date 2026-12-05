import { requireAdminPage } from '@/lib/auth';
import { getEnv } from '@ecommerce/config';
import { eq, getDb, merchantUsers, merchants, users } from '@ecommerce/db';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MerchantStatusActions } from './merchant-status-actions';

export const dynamic = 'force-dynamic';

export default async function AdminMerchantDetailPage({
  params,
}: {
  params: Promise<{ merchantId: string }>;
}) {
  await requireAdminPage();
  const { merchantId } = await params;
  const env = getEnv();
  const db = getDb();

  const [merchant] = await db
    .select()
    .from(merchants)
    .where(eq(merchants.id, merchantId))
    .limit(1);

  if (!merchant) {
    notFound();
  }

  const staff = await db
    .select({
      role: merchantUsers.role,
      name: users.name,
      email: users.email,
    })
    .from(merchantUsers)
    .innerJoin(users, eq(merchantUsers.userId, users.id))
    .where(eq(merchantUsers.merchantId, merchant.id));

  const storeUrl = `${env.DEFAULT_STORE_PROTOCOL}://${merchant.slug}.${env.ROOT_DOMAIN}`;

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <div className="mb-6">
        <Link href="/admin/merchants" className="text-sm text-neutral-500 hover:underline">
          ← Back to Merchants
        </Link>
        <h1 className="mt-2 text-2xl font-bold">{merchant.name}</h1>
        <p className="text-sm text-neutral-600">
          Slug: <code>{merchant.slug}</code> · Status: <strong>{merchant.status}</strong>
        </p>
      </div>

      <div className="space-y-6">
        <section className="rounded-xl border border-neutral-200 bg-white p-6">
          <h2 className="text-lg font-semibold">Store Details</h2>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-neutral-500">Storefront URL</dt>
              <dd>
                <a href={storeUrl} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">
                  {storeUrl}
                </a>
              </dd>
            </div>
            <div>
              <dt className="text-neutral-500">Commission</dt>
              <dd>{(merchant.commissionBps / 100).toFixed(2)}% ({merchant.commissionBps} bps)</dd>
            </div>
            <div>
              <dt className="text-neutral-500">Contact Email</dt>
              <dd>{merchant.contactEmail ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-neutral-500">Contact Phone</dt>
              <dd>{merchant.contactPhone ?? '—'}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-xl border border-neutral-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold">Merchant Governance</h2>
          <MerchantStatusActions merchantId={merchant.id} currentStatus={merchant.status} />
        </section>

        <section className="rounded-xl border border-neutral-200 bg-white p-6">
          <h2 className="mb-3 text-lg font-semibold">Assigned Users</h2>
          {staff.length === 0 ? (
            <p className="text-sm text-neutral-500">No users assigned.</p>
          ) : (
            <ul className="divide-y divide-neutral-200 text-sm">
              {staff.map((u) => (
                <li key={u.email} className="flex items-center justify-between py-2">
                  <span>
                    {u.name} ({u.email})
                  </span>
                  <span className="rounded bg-neutral-100 px-2 py-0.5 text-xs">{u.role}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
