import { MerchantShell } from '@/components/layout/merchant-shell';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { requireMerchantPage } from '@/lib/auth';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import { listMerchantReviews } from '@ecommerce/reviews';
import { Star } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function MerchantReviewsPage() {
  const { session, membership } = await requireMerchantPage();
  const env = getEnv();
  const reviews = await listMerchantReviews(getDb(), membership.merchantId);
  const storeUrl = `${env.DEFAULT_STORE_PROTOCOL}://${membership.merchantSlug}.${env.ROOT_DOMAIN}`;

  return (
    <MerchantShell user={session.user} membership={membership} storeUrl={storeUrl}>
      <PageHeader
        title={`Product Reviews (${reviews.length})`}
        description="Verified-purchase feedback from customers on your products."
        breadcrumbs={[{ label: 'Overview', href: '/dashboard' }, { label: 'Reviews' }]}
      />

      {reviews.length === 0 ? (
        <EmptyState
          icon={Star}
          title="No customer reviews yet"
          description="Verified customer reviews for your products will appear here."
        />
      ) : (
        <div className="space-y-3">
          {reviews.map((r) => (
            <Card key={r.id}>
              <CardHeader className="flex flex-row items-center justify-between gap-4 pb-2">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="tabular-nums">
                    {r.rating} / 5 ★
                  </Badge>
                  <CardTitle>{r.title}</CardTitle>
                </div>
                <StatusBadge status={r.status} />
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p className="text-muted-foreground">{r.body}</p>
                {r.merchantReply && (
                  <div className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
                    <strong className="text-foreground">Your reply:</strong> {r.merchantReply}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </MerchantShell>
  );
}
