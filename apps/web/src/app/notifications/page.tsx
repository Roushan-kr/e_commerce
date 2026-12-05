import { getServerSession } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { listUserNotifications } from '@ecommerce/notifications';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function CustomerNotificationsPage() {
  const session = await getServerSession();
  const list = session ? await listUserNotifications(getDb(), session.user.id) : [];

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <div className="mb-6">
        <Link href="/" className="text-sm text-neutral-500 hover:underline">
          ← Back to Storefront
        </Link>
        <h1 className="mt-2 text-2xl font-bold">Notifications</h1>
      </div>

      {!session ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-sm text-neutral-600">
          Please sign in to view your notifications.
        </div>
      ) : list.length === 0 ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-sm text-neutral-600">
          No notifications yet.
        </div>
      ) : (
        <div className="space-y-3">
          {list.map((n) => (
            <div
              key={n.id}
              className={`rounded-xl border p-4 ${
                n.isRead ? 'border-neutral-200 bg-white' : 'border-neutral-400 bg-neutral-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <p className="font-semibold">{n.title}</p>
                <span className="text-xs text-neutral-500">
                  {n.createdAt.toISOString().slice(0, 10)}
                </span>
              </div>
              <p className="mt-1 text-sm text-neutral-600">{n.body}</p>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
