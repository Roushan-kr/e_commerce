import { requireMerchantPage } from '@/lib/auth';
import { getMerchantSuborderById } from '@ecommerce/commerce';
import { eq, getDb, shipments } from '@ecommerce/db';
import { listMerchantPickupAddresses } from '@ecommerce/shipping';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { CreateShipmentForm } from './create-shipment-form';

export const dynamic = 'force-dynamic';

export default async function MerchantOrderShippingPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { membership } = await requireMerchantPage();
  const { orderId } = await params;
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

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <div className="mb-6">
        <Link href={`/dashboard/orders/${orderId}`} className="text-sm text-neutral-500 hover:underline">
          ← Back to Order
        </Link>
        <h1 className="mt-2 text-2xl font-bold">
          Create Shipment for {detail.suborder.merchantOrderNumber}
        </h1>
      </div>

      {detail.order.paymentStatus !== 'paid' ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm text-amber-900">
          Order payment must be completed before creating a shipment.
        </div>
      ) : (
        <CreateShipmentForm orderId={detail.suborder.id} addresses={addresses} />
      )}
    </main>
  );
}
