import { StorefrontShell } from '@/components/layout/storefront-shell';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getServerSession } from '@/lib/auth';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import { listCustomerTickets } from '@ecommerce/support';
import { LifeBuoy } from 'lucide-react';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function CustomerSupportPage() {
  const [session, env] = await Promise.all([getServerSession(), Promise.resolve(getEnv())]);
  const tickets = session ? await listCustomerTickets(getDb(), session.user.id) : [];

  return (
    <StorefrontShell brandName={env.APP_NAME}>
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <PageHeader
          title="Customer Support & Grievances"
          description="Contact platform support or track your existing support tickets."
          breadcrumbs={[{ label: 'Storefront', href: '/' }, { label: 'Support' }]}
        />

        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Support &amp; Grievance Officer</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm text-muted-foreground">
            <p>
              Support: <strong className="text-foreground">{env.SUPPORT_EMAIL}</strong> ·{' '}
              {env.SUPPORT_PHONE}
            </p>
            <p>
              Grievance Officer:{' '}
              <strong className="text-foreground">{env.GRIEVANCE_OFFICER_NAME}</strong> (
              {env.GRIEVANCE_OFFICER_EMAIL})
            </p>
          </CardContent>
        </Card>

        {!session ? (
          <EmptyState
            icon={LifeBuoy}
            title="Sign in required"
            description="Please sign in to submit or view support tickets."
          />
        ) : tickets.length === 0 ? (
          <EmptyState
            icon={LifeBuoy}
            title="No support tickets yet"
            description="Submitted support requests will appear here."
          />
        ) : (
          <div className="space-y-3">
            {tickets.map((t) => (
              <Link key={t.id} href={`/support/${t.id}`} className="block">
                <Card className="transition-colors hover:border-foreground/30">
                  <CardContent className="flex items-center justify-between gap-4 p-5">
                    <div>
                      <p className="font-semibold">
                        <span className="font-mono text-xs text-muted-foreground">
                          {t.ticketReference}
                        </span>{' '}
                        — {t.subject}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground capitalize">
                        Category: {t.category.replace(/_/g, ' ')} · Priority: {t.priority}
                      </p>
                    </div>
                    <StatusBadge status={t.status} />
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </main>
    </StorefrontShell>
  );
}
