import { StorefrontShell } from '@/components/layout/storefront-shell';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getServerSession } from '@/lib/auth';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import { getTicketDetail } from '@ecommerce/support';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function CustomerTicketDetailPage({
  params,
}: {
  params: Promise<{ ticketId: string }>;
}) {
  const [session, env] = await Promise.all([getServerSession(), Promise.resolve(getEnv())]);
  if (!session) notFound();

  const { ticketId } = await params;
  const detail = await getTicketDetail(getDb(), ticketId, {
    role: 'customer',
    userId: session.user.id,
  }).catch(() => null);
  if (!detail) notFound();

  return (
    <StorefrontShell brandName={env.APP_NAME}>
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <PageHeader
          title={`${detail.ticket.ticketReference}: ${detail.ticket.subject}`}
          description={`Category: ${detail.ticket.category.replace(/_/g, ' ')}`}
          breadcrumbs={[
            { label: 'Storefront', href: '/' },
            { label: 'Support', href: '/support' },
            { label: detail.ticket.ticketReference },
          ]}
          actions={<StatusBadge status={detail.ticket.status} />}
        />

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Issue Description</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">{detail.ticket.description}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Conversation ({detail.messages.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {detail.messages.length === 0 ? (
                <p className="text-sm text-muted-foreground">No replies yet.</p>
              ) : (
                <ul className="space-y-3 text-sm">
                  {detail.messages.map((m) => (
                    <li key={m.id} className="rounded-lg border border-border bg-muted/30 p-4">
                      <Badge variant="outline" className="mb-2 uppercase">
                        {m.senderRole}
                      </Badge>
                      <p>{m.body}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </StorefrontShell>
  );
}
