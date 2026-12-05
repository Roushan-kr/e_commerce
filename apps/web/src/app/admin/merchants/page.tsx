import { LogoutButton } from '@/components/logout-button';
import { requireAdminPage } from '@/lib/auth';
import { getEnv } from '@ecommerce/config';
import { desc, getDb, merchants } from '@ecommerce/db';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function AdminMerchantsPage() {
  await requireAdminPage();
  const env = getEnv();
  const db = getDb();

  const rows = await db.select().from(merchants).orderBy(desc(merchants.createdAt));

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-6">
        <div>
          <Link href="/admin" className="text-sm text-neutral-500 hover:underline">
            ← Admin Overview
          </Link>
          <h1 className="mt-1 text-2xl font-bold">Merchants</h1>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/admin/merchants/new"
            className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
          >
            + New Merchant
          </Link>
          <LogoutButton redirectTo="/admin/login" />
        </div>
      </header>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-neutral-600">
          No merchants registered yet.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-neutral-200 bg-neutral-50 text-xs uppercase text-neutral-500">
              <tr>
                <th className="px-4 py-3">Store Name</th>
                <th className="px-4 py-3">Storefront URL</th>
                <th className="px-4 py-3">Commission</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {rows.map((m) => {
                const storeUrl = `${env.DEFAULT_STORE_PROTOCOL}://${m.slug}.${env.ROOT_DOMAIN}`;
                return (
                  <tr key={m.id} className="hover:bg-neutral-50">
                    <td className="px-4 py-3 font-medium">{m.name}</td>
                    <td className="px-4 py-3">
                      <a
                        href={storeUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-600 hover:underline"
                      >
                        {m.slug}.{env.ROOT_DOMAIN}
                      </a>
                    </td>
                    <td className="px-4 py-3">{(m.commissionBps / 100).toFixed(2)}%</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-medium">
                        {m.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/merchants/${m.id}`}
                        className="font-medium text-neutral-900 hover:underline"
                      >
                        Manage
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
