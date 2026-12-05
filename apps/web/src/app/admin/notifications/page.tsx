import { LogoutButton } from '@/components/logout-button';
import { requireAdminPage } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { listAdminNotificationsAndOutbox } from '@ecommerce/notifications';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function AdminNotificationsPage() {
  await requireAdminPage();
  const data = await listAdminNotificationsAndOutbox(getDb());

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="mb-8 flex items-center justify-between border-b border-neutral-200 pb-6">
        <div>
          <Link href="/admin" className="text-sm text-neutral-500 hover:underline">
            ← Admin Overview
          </Link>
          <h1 className="mt-1 text-2xl font-bold">Notification Delivery Monitoring</h1>
        </div>
        <LogoutButton redirectTo="/admin/login" />
      </header>

      <section className="rounded-xl border border-neutral-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-semibold">Outbox ({data.outbox.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-neutral-200 text-xs uppercase text-neutral-500">
              <tr>
                <th className="py-2 pr-4">Channel</th>
                <th className="py-2 pr-4">Recipient</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2">Attempts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {data.outbox.map((o) => (
                <tr key={o.id}>
                  <td className="py-2 pr-4 uppercase text-xs">{o.channel}</td>
                  <td className="py-2 pr-4">{o.recipientEmail ?? 'in-app'}</td>
                  <td className="py-2 pr-4 uppercase text-xs">{o.status}</td>
                  <td className="py-2">{o.attempts}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
