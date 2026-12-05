import { LogoutButton } from '@/components/logout-button';
import { requireAdminPage } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { listAllReviewsForAdmin } from '@ecommerce/reviews';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function AdminReviewsPage() {
  await requireAdminPage();
  const reviews = await listAllReviewsForAdmin(getDb());

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="mb-8 flex items-center justify-between border-b border-neutral-200 pb-6">
        <div>
          <Link href="/admin" className="text-sm text-neutral-500 hover:underline">
            ← Admin Overview
          </Link>
          <h1 className="mt-1 text-2xl font-bold">Review Moderation ({reviews.length})</h1>
        </div>
        <LogoutButton redirectTo="/admin/login" />
      </header>

      <div className="space-y-3">
        {reviews.map((r) => (
          <div key={r.id} className="rounded-xl border border-neutral-200 bg-white p-5 text-sm">
            <div className="flex items-center justify-between">
              <p className="font-semibold">
                {r.rating}/5 — {r.title}
                {r.isReported && (
                  <span className="ml-2 rounded bg-red-100 px-2 py-0.5 text-xs text-red-700">
                    Reported
                  </span>
                )}
              </p>
              <span className="rounded bg-neutral-100 px-2 py-0.5 text-xs uppercase">
                {r.status}
              </span>
            </div>
            <p className="mt-1 text-neutral-700">{r.body}</p>
          </div>
        ))}
      </div>
    </main>
  );
}
