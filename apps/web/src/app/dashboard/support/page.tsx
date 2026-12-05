import { LogoutButton } from '@/components/logout-button';
import { requireMerchantPage } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { listMerchantTickets } from '@ecommerce/support';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function MerchantSupportPage() {
  const { membership } = await requireMerchantPage();
  const tickets = await listMerchantTickets(getDb(), membership.merchantId);

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="mb-8 flex items-center justify-between border-b border-neutral-200 pb-6">
        <div>
          <Link href="/dashboard" className="text-sm text-neutral-500 hover:underline">
            ← Dashboard Overview
          </Link>
          <h1 className="mt-1 text-2xl font-bold">Assigned Support Tickets ({tickets.length})</h1>
        </div>
        <LogoutButton redirectTo="/dashboard/login" />
      </header>

      {tickets.length === 0 ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-sm text-neutral-600">
          No support tickets assigned to your store.
        </div>
      ) : (
        <div className="space-y-3">
          {tickets.map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between rounded-xl border border-neutral-200 bg-white p-5 text-sm"
            >
              <div>
                <p className="font-semibold">
                  {t.ticketReference} — {t.subject}
                </p>
                <p className="text-xs text-neutral-500">
                  Category: {t.category} · Priority: {t.priority}
                </p>
              </div>
              <span className="rounded bg-neutral-100 px-2.5 py-0.5 text-xs uppercase">
                {t.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
