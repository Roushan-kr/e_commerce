import { MerchantShell } from '@/components/layout/merchant-shell';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { requireMerchantPage } from '@/lib/auth';
import { getMerchantSuborderById } from '@ecommerce/commerce';
import { getEnv } from '@ecommerce/config';
import { eq, getDb, shipments } from '@ecommerce/db';
import { listMerchantPickupAddresses } from '@ecommerce/shipping';
import { notFound, redirect } from 'next/navigation';
import { CreateShipmentForm } from './create-shipment-form';

export const dynamic = 'force-dynamic';

export default async function MerchantOrderShippingPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { session, membership } = await requireMerchantPage();
  const { orderId } = await params;
  const env = getEnv();
  const db = getDb();

  const detail = await getMerchantSuborderById(db, membership.merchantId, orderId).catch(
    () => null,
  );
  if (!detail) {
    notFound();
  }

  const [existingShipment] = await db
    .select()
    .from(shipments)
    .where(eq(shipments.merchantOrderId, detail.suborder.id))
    .limit(1);

  if (existingShipment) {
    redirect(`/dashboard/shipping/${existingShipment.id}`);
  }

  const addresses = await listMerchantPickupAddresses(db, membership.merchantId);
  const storeUrl = `${env.DEFAULT_STORE_PROTOCOL}://${membership.merchantSlug}.${env.ROOT_DOMAIN}`;

  return (
    <MerchantShell user={session.user} membership={membership} storeUrl={storeUrl}>
      <PageHeader
        title={`Create Shipment: ${detail.suborder.merchantOrderNumber}`}
        description="Calculate courier rates and dispatch this merchant suborder."
        breadcrumbs={[
          { label: 'Overview', href: '/dashboard' },
          { label: 'Orders', href: '/dashboard/orders' },
          { label: detail.suborder.merchantOrderNumber, href: `/dashboard/orders/${orderId}` },
          { label: 'Shipping' },
        ]}
      />

      <div className="max-w-3xl">
        {detail.order.paymentStatus !== 'paid' ? (
          <Card className="border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30">
            <CardContent className="p-6 text-sm text-amber-900 dark:text-amber-200">
              Order payment must be completed before creating a shipment.
            </CardContent>
          </Card>
        ) : (
          <CreateShipmentForm orderId={detail.suborder.id} addresses={addresses} />
        )}
      </div>
    </MerchantShell>
  );
}
