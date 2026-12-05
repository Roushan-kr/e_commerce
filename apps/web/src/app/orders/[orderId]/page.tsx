import { MockPaymentButtons } from '@/app/checkout/success/mock-payment-buttons';
import { getServerCartIdentity } from '@/lib/auth';
import { formatInrFromPaise } from '@/lib/money';
import { getCustomerOrderById } from '@ecommerce/commerce';
import { getDb } from '@ecommerce/db';
import Link from 'next/link';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function CustomerOrderDetailPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  const identity = await getServerCartIdentity();
  const detail = await getCustomerOrderById(getDb(), orderId, identity).catch(() => null);
  if (!detail) {
    notFound();
  }

  const { order, merchantOrders } = detail;

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <div className="mb-6">
        <Link href="/orders" className="text-sm text-neutral-500 hover:underline">
          ← Back to My Orders
        </Link>
        <h1 className="mt-2 text-2xl font-bold">Order {order.orderNumber}</h1>
        <p className="text-sm text-neutral-600">
          Status: <strong>{order.status}</strong> · Payment: <strong>{order.paymentStatus}</strong>{' '}
          · Total: <strong>{formatInrFromPaise(order.totalPaise)}</strong> ·{' '}
          <Link href={`/orders/${order.id}/tracking`} className="text-blue-600 hover:underline">
            Track Shipments →
          </Link>
        </p>
      </div>

      <div className="space-y-6">
        <MockPaymentButtons orderId={order.id} paymentStatus={order.paymentStatus} />

        <section className="rounded-xl border border-neutral-200 bg-white p-6 text-sm">
          <h2 className="mb-2 text-base font-semibold">Shipping Details</h2>
          <p>{order.customerName}</p>
          <p className="text-neutral-600">
            {order.customerEmail} · {order.customerPhone}
          </p>
          <p className="mt-1 text-neutral-600">
            {order.shippingAddress.line1}
            {order.shippingAddress.line2 ? `, ${order.shippingAddress.line2}` : ''},{' '}
            {order.shippingAddress.city}, {order.shippingAddress.state}{' '}
            {order.shippingAddress.postalCode}
          </p>
        </section>

        {merchantOrders.map(({ suborder, merchantName, items }) => (
          <section
            key={suborder.id}
            className="rounded-xl border border-neutral-200 bg-white p-6"
          >
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
              <div>
                <h2 className="font-semibold">{merchantName}</h2>
                <p className="text-xs text-neutral-500">
                  Suborder: {suborder.merchantOrderNumber} · Status: {suborder.status}
                </p>
              </div>
              <span className="font-semibold">{formatInrFromPaise(suborder.subtotalPaise)}</span>
            </div>
            <ul className="mt-3 divide-y divide-neutral-200 text-sm">
              {items.map((item) => (
                <li key={item.id} className="flex justify-between py-2">
                  <span>
                    {item.productName} ({formatInrFromPaise(item.unitPricePaise)} × {item.quantity})
                  </span>
                  <span>{formatInrFromPaise(item.lineTotalPaise)}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
