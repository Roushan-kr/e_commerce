import { getServerSession } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { getTicketDetail } from '@ecommerce/support';
import Link from 'next/link';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function CustomerTicketDetailPage({
  params,
}: {
  params: Promise<{ ticketId: string }>;
}) {
  const session = await getServerSession();
  if (!session) notFound();

  const { ticketId } = await params;
  const detail = await getTicketDetail(getDb(), ticketId, {
    role: 'customer',
    userId: session.user.id,
  }).catch(() => null);
  if (!detail) notFound();

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <div className="mb-6">
        <Link href="/support" className="text-sm text-neutral-500 hover:underline">
          ← Back to Support
        </Link>
        <h1 className="mt-2 text-2xl font-bold">
          {detail.ticket.ticketReference}: {detail.ticket.subject}
        </h1>
        <p className="text-sm text-neutral-600">
          Status: <strong>{detail.ticket.status}</strong> · Category: {detail.ticket.category}
        </p>
      </div>

      <section className="mb-6 rounded-xl border border-neutral-200 bg-white p-6 text-sm">
        <p className="text-neutral-700">{detail.ticket.description}</p>
      </section>

      <section className="rounded-xl border border-neutral-200 bg-white p-6">
        <h2 className="mb-3 text-base font-semibold">Messages</h2>
        {detail.messages.length === 0 ? (
          <p className="text-sm text-neutral-500">No replies yet.</p>
        ) : (
          <ul className="space-y-3 text-sm">
            {detail.messages.map((m) => (
              <li key={m.id} className="rounded-lg border border-neutral-200 p-3">
                <p className="text-xs font-medium uppercase text-neutral-500">{m.senderRole}</p>
                <p className="mt-1">{m.body}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
