import { requireMerchantPage } from '@/lib/auth';
import { formatInrFromPaise } from '@/lib/money';
import { getMerchantSuborderById } from '@ecommerce/commerce';
import { getDb } from '@ecommerce/db';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SuborderStatusActions } from './suborder-status-actions';

export const dynamic = 'force-dynamic';

export default async function MerchantOrderDetailPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { membership } = await requireMerchantPage();
  const { orderId } = await params;

  const detail = await getMerchantSuborderById(
    getDb(),
    membership.merchantId,
    orderId,
  ).catch(() => null);

  if (!detail) {
    notFound();
  }

  const { suborder, order, items } = detail;

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <div className="mb-6">
        <Link href="/dashboard/orders" className="text-sm text-neutral-500 hover:underline">
          ← Back to Merchant Orders
        </Link>
        <h1 className="mt-2 text-2xl font-bold">{suborder.merchantOrderNumber}</h1>
        <p className="text-sm text-neutral-600">
          Parent Order: {order.orderNumber} · Status: <strong>{suborder.status}</strong> ·
          Payment: <strong>{order.paymentStatus}</strong>
        </p>
      </div>

      <div className="space-y-6">
        <section className="rounded-xl border border-neutral-200 bg-white p-6 text-sm">
          <h2 className="mb-3 text-base font-semibold">Financial Snapshot</h2>
          <dl className="grid gap-3 sm:grid-cols-3">
            <div>
              <dt className="text-neutral-500">Subtotal</dt>
              <dd className="font-semibold">{formatInrFromPaise(suborder.subtotalPaise)}</dd>
            </div>
            <div>
              <dt className="text-neutral-500">
                Platform Commission ({(suborder.commissionRateBps / 100).toFixed(2)}%)
              </dt>
              <dd className="font-semibold">{formatInrFromPaise(suborder.commissionPaise)}</dd>
            </div>
            <div>
              <dt className="text-neutral-500">Merchant Payable</dt>
              <dd className="font-semibold text-emerald-700">
                {formatInrFromPaise(suborder.merchantAmountPaise)}
              </dd>
            </div>
          </dl>
        </section>

        <section className="rounded-xl border border-neutral-200 bg-white p-6">
          <h2 className="mb-3 text-base font-semibold">Items</h2>
          <ul className="divide-y divide-neutral-200 text-sm">
            {items.map((item) => (
              <li key={item.id} className="flex justify-between py-2">
                <span>
                  {item.productName} ({formatInrFromPaise(item.unitPricePaise)} × {item.quantity})
                </span>
                <span className="font-medium">{formatInrFromPaise(item.lineTotalPaise)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-neutral-200 bg-white p-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold">Order Status Transition</h2>
            <Link
              href={`/dashboard/orders/${suborder.id}/shipping`}
              className="text-sm font-medium text-blue-600 hover:underline"
            >
              Manage Shipping →
            </Link>
          </div>
          <SuborderStatusActions orderId={suborder.id} currentStatus={suborder.status} />
        </section>
      </div>
    </main>
  );
}
