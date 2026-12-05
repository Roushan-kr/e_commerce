import { LogoutButton } from '@/components/logout-button';
import { requireMerchantPage } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { listMerchantNotifications } from '@ecommerce/notifications';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function MerchantNotificationsPage() {
  const { membership } = await requireMerchantPage();
  const list = await listMerchantNotifications(getDb(), membership.merchantId);

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="mb-8 flex items-center justify-between border-b border-neutral-200 pb-6">
        <div>
          <Link href="/dashboard" className="text-sm text-neutral-500 hover:underline">
            ← Dashboard Overview
          </Link>
          <h1 className="mt-1 text-2xl font-bold">Store Notifications ({list.length})</h1>
        </div>
        <LogoutButton redirectTo="/dashboard/login" />
      </header>

      {list.length === 0 ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-sm text-neutral-600">
          No notifications yet.
        </div>
      ) : (
        <div className="space-y-3">
          {list.map((n) => (
            <div key={n.id} className="rounded-xl border border-neutral-200 bg-white p-4 text-sm">
              <p className="font-semibold">{n.title}</p>
              <p className="mt-1 text-neutral-600">{n.body}</p>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
