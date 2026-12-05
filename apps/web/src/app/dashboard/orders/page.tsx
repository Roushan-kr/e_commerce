import { LogoutButton } from '@/components/logout-button';
import { requireMerchantPage } from '@/lib/auth';
import { formatInrFromPaise } from '@/lib/money';
import { getMerchantSuborders } from '@ecommerce/commerce';
import { getDb } from '@ecommerce/db';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function MerchantOrdersPage() {
  const { membership } = await requireMerchantPage();
  const rows = await getMerchantSuborders(getDb(), membership.merchantId);

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-6">
        <div>
          <Link href="/dashboard" className="text-sm text-neutral-500 hover:underline">
            ← Dashboard Overview
          </Link>
          <h1 className="mt-1 text-2xl font-bold">Merchant Orders ({rows.length})</h1>
        </div>
        <LogoutButton redirectTo="/dashboard/login" />
      </header>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-neutral-600">
          No orders yet for your store.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-neutral-200 bg-neutral-50 text-xs uppercase text-neutral-500">
              <tr>
                <th className="px-4 py-3">Suborder #</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Subtotal</th>
                <th className="px-4 py-3">Commission</th>
                <th className="px-4 py-3">Net Payable</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {rows.map(({ suborder, customerName, paymentStatus }) => (
                <tr key={suborder.id} className="hover:bg-neutral-50">
                  <td className="px-4 py-3 font-medium">{suborder.merchantOrderNumber}</td>
                  <td className="px-4 py-3">{customerName}</td>
                  <td className="px-4 py-3">{formatInrFromPaise(suborder.subtotalPaise)}</td>
                  <td className="px-4 py-3">{formatInrFromPaise(suborder.commissionPaise)}</td>
                  <td className="px-4 py-3 font-medium">
                    {formatInrFromPaise(suborder.merchantAmountPaise)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-medium uppercase">
                      {suborder.status} ({paymentStatus})
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/dashboard/orders/${suborder.id}`}
                      className="font-medium text-neutral-900 hover:underline"
                    >
                      Manage
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
