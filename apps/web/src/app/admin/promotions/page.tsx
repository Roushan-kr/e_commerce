import { LogoutButton } from '@/components/logout-button';
import { requireAdminPage } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { listCoupons } from '@ecommerce/promotions';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function AdminPromotionsPage() {
  await requireAdminPage();
  const list = await listCoupons(getDb());

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="mb-8 flex items-center justify-between border-b border-neutral-200 pb-6">
        <div>
          <Link href="/admin" className="text-sm text-neutral-500 hover:underline">
            ← Admin Overview
          </Link>
          <h1 className="mt-1 text-2xl font-bold">Coupons & Promotions ({list.length})</h1>
        </div>
        <LogoutButton redirectTo="/admin/login" />
      </header>

      <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-neutral-200 bg-neutral-50 text-xs uppercase text-neutral-500">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Funding</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Redemptions</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200">
            {list.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-3 font-mono font-semibold">{c.code}</td>
                <td className="px-4 py-3 uppercase text-xs">{c.fundingOwner}</td>
                <td className="px-4 py-3">{c.discountType}</td>
                <td className="px-4 py-3">
                  {c.currentRedemptions} / {c.maxTotalRedemptions ?? '∞'}
                </td>
                <td className="px-4 py-3 uppercase text-xs">{c.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
