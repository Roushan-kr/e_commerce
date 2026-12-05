import { MerchantShell } from '@/components/layout/merchant-shell';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { requireMerchantPage } from '@/lib/auth';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import { listMerchantPickupAddresses } from '@ecommerce/shipping';
import { MapPin } from 'lucide-react';
import { PickupAddressForm } from './pickup-address-form';

export const dynamic = 'force-dynamic';

export default async function PickupAddressesPage() {
  const { session, membership } = await requireMerchantPage();
  const env = getEnv();
  const addresses = await listMerchantPickupAddresses(getDb(), membership.merchantId);
  const storeUrl = `${env.DEFAULT_STORE_PROTOCOL}://${membership.merchantSlug}.${env.ROOT_DOMAIN}`;

  return (
    <MerchantShell user={session.user} membership={membership} storeUrl={storeUrl}>
      <PageHeader
        title="Pickup Addresses"
        description="Manage dispatch locations used for shipping rate calculation and carrier pickups."
        breadcrumbs={[
          { label: 'Overview', href: '/dashboard' },
          { label: 'Pickup Addresses' },
        ]}
      />

      <div className="max-w-3xl space-y-6">
        {addresses.length === 0 ? (
          <EmptyState
            icon={MapPin}
            title="No pickup addresses configured"
            description="Add a warehouse or dispatch address below to enable shipping."
          />
        ) : (
          <div className="space-y-3">
            {addresses.map((addr) => (
              <Card key={addr.id}>
                <CardContent className="flex items-start justify-between gap-4 p-5 text-sm">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold">{addr.contactName}</p>
                      <span className="text-muted-foreground">({addr.contactPhone})</span>
                      {addr.isDefault && <Badge variant="success">Default</Badge>}
                    </div>
                    <p className="mt-1 text-muted-foreground">
                      {addr.addressLine1}, {addr.city}, {addr.state} {addr.postalCode}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <PickupAddressForm />
      </div>
    </MerchantShell>
  );
}
