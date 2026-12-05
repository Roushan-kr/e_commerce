import { LogoutButton } from '@/components/logout-button';
import { requireMerchantPage } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { listMerchantShipments } from '@ecommerce/shipping';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function MerchantShippingPage() {
  const { membership } = await requireMerchantPage();
  const rows = await listMerchantShipments(getDb(), membership.merchantId);

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-6">
        <div>
          <Link href="/dashboard" className="text-sm text-neutral-500 hover:underline">
            ← Dashboard Overview
          </Link>
          <h1 className="mt-1 text-2xl font-bold">Shipments ({rows.length})</h1>
        </div>
        <LogoutButton redirectTo="/dashboard/login" />
      </header>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-neutral-600">
          No shipments created yet. Open a paid order under Orders to create a shipment.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-neutral-200 bg-neutral-50 text-xs uppercase text-neutral-500">
              <tr>
                <th className="px-4 py-3">Suborder</th>
                <th className="px-4 py-3">Courier</th>
                <th className="px-4 py-3">AWB</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {rows.map(({ shipment, merchantOrderNumber }) => (
                <tr key={shipment.id} className="hover:bg-neutral-50">
                  <td className="px-4 py-3 font-medium">{merchantOrderNumber}</td>
                  <td className="px-4 py-3">{shipment.courierName ?? shipment.provider}</td>
                  <td className="px-4 py-3 font-mono text-xs">{shipment.awbCode ?? 'Pending'}</td>
                  <td className="px-4 py-3 uppercase text-xs">{shipment.status}</td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/dashboard/shipping/${shipment.id}`}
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
