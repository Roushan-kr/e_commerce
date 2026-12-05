import { getServerSession } from '@/lib/auth';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import { listCustomerTickets } from '@ecommerce/support';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function CustomerSupportPage() {
  const [session, env] = await Promise.all([getServerSession(), Promise.resolve(getEnv())]);
  const tickets = session ? await listCustomerTickets(getDb(), session.user.id) : [];

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <div className="mb-6">
        <Link href="/" className="text-sm text-neutral-500 hover:underline">
          ← Back to Storefront
        </Link>
        <h1 className="mt-2 text-2xl font-bold">Customer Support & Grievances</h1>
      </div>

      <section className="mb-6 rounded-xl border border-neutral-200 bg-white p-5 text-sm">
        <h2 className="font-semibold">Support & Grievance Officer</h2>
        <p className="mt-1 text-neutral-600">
          Support: {env.SUPPORT_EMAIL} · {env.SUPPORT_PHONE}
        </p>
        <p className="text-neutral-600">
          Grievance Officer: {env.GRIEVANCE_OFFICER_NAME} ({env.GRIEVANCE_OFFICER_EMAIL})
        </p>
      </section>

      {!session ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-sm text-neutral-600">
          Please sign in to submit or view support tickets.
        </div>
      ) : tickets.length === 0 ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-sm text-neutral-600">
          No support tickets submitted yet.
        </div>
      ) : (
        <div className="space-y-3">
          {tickets.map((t) => (
            <Link
              key={t.id}
              href={`/support/${t.id}`}
              className="flex items-center justify-between rounded-xl border border-neutral-200 bg-white p-5 hover:border-neutral-400"
            >
              <div>
                <p className="font-semibold">
                  {t.ticketReference} — {t.subject}
                </p>
                <p className="text-xs text-neutral-500">
                  Category: {t.category} · Priority: {t.priority}
                </p>
              </div>
              <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs uppercase">
                {t.status}
              </span>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
