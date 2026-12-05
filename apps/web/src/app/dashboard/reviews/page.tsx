import { LogoutButton } from '@/components/logout-button';
import { requireMerchantPage } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { listMerchantReviews } from '@ecommerce/reviews';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function MerchantReviewsPage() {
  const { membership } = await requireMerchantPage();
  const reviews = await listMerchantReviews(getDb(), membership.merchantId);

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="mb-8 flex items-center justify-between border-b border-neutral-200 pb-6">
        <div>
          <Link href="/dashboard" className="text-sm text-neutral-500 hover:underline">
            ← Dashboard Overview
          </Link>
          <h1 className="mt-1 text-2xl font-bold">Product Reviews ({reviews.length})</h1>
        </div>
        <LogoutButton redirectTo="/dashboard/login" />
      </header>

      {reviews.length === 0 ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-sm text-neutral-600">
          No customer reviews yet.
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map((r) => (
            <div key={r.id} className="rounded-xl border border-neutral-200 bg-white p-5 text-sm">
              <div className="flex items-center justify-between">
                <p className="font-semibold">
                  {r.rating}/5 — {r.title}
                </p>
                <span className="rounded bg-neutral-100 px-2 py-0.5 text-xs uppercase">
                  {r.status}
                </span>
              </div>
              <p className="mt-1 text-neutral-700">{r.body}</p>
              {r.merchantReply && (
                <p className="mt-2 rounded bg-neutral-50 p-2 text-xs text-neutral-600">
                  Your reply: {r.merchantReply}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
