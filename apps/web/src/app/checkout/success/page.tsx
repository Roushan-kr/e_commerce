import { getServerCartIdentity } from '@/lib/auth';
import { formatInrFromPaise } from '@/lib/money';
import { getCustomerOrderById } from '@ecommerce/commerce';
import { getDb } from '@ecommerce/db';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MockPaymentButtons } from './mock-payment-buttons';

export const dynamic = 'force-dynamic';

export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ orderId?: string }>;
}) {
  const { orderId } = await searchParams;
  if (!orderId) {
    notFound();
  }

  const identity = await getServerCartIdentity();
  const detail = await getCustomerOrderById(getDb(), orderId, identity).catch(() => null);
  if (!detail) {
    notFound();
  }

  const { order, merchantOrders } = detail;

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Order {order.orderNumber}</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Status: <strong>{order.status}</strong> · Payment: <strong>{order.paymentStatus}</strong>{' '}
          · Total: <strong>{formatInrFromPaise(order.totalPaise)}</strong>
        </p>
      </div>

      <div className="space-y-6">
        <MockPaymentButtons orderId={order.id} paymentStatus={order.paymentStatus} />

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
                    {item.productName} × {item.quantity}
                  </span>
                  <span>{formatInrFromPaise(item.lineTotalPaise)}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <div className="flex gap-4 text-sm">
          <Link href={`/orders/${order.id}`} className="font-medium text-blue-600 hover:underline">
            View Full Order Details →
          </Link>
          <Link href="/" className="text-neutral-600 hover:underline">
            Continue Shopping
          </Link>
        </div>
      </div>
    </main>
  );
}
