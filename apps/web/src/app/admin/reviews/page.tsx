import { AdminShell } from '@/components/layout/admin-shell';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { requireAdminPage } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { listAllReviewsForAdmin } from '@ecommerce/reviews';
import { Star } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function AdminReviewsPage() {
  const session = await requireAdminPage();
  const reviews = await listAllReviewsForAdmin(getDb());

  return (
    <AdminShell user={session.user}>
      <PageHeader
        title={`Review Moderation (${reviews.length})`}
        description="Inspect verified-purchase customer reviews and reported feedback."
        breadcrumbs={[{ label: 'Overview', href: '/admin' }, { label: 'Reviews' }]}
      />

      {reviews.length === 0 ? (
        <EmptyState
          icon={Star}
          title="No product reviews yet"
          description="Verified customer reviews will appear here once submitted."
        />
      ) : (
        <div className="space-y-3">
          {reviews.map((r) => (
            <Card key={r.id}>
              <CardHeader className="flex flex-row items-center justify-between gap-4 pb-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="tabular-nums">
                    {r.rating} / 5 ★
                  </Badge>
                  <CardTitle>{r.title}</CardTitle>
                  {r.isReported && <Badge variant="destructive">Reported</Badge>}
                </div>
                <StatusBadge status={r.status} />
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">{r.body}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </AdminShell>
  );
}
