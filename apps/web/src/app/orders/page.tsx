import { getServerCartIdentity } from '@/lib/auth';
import { formatInrFromPaise } from '@/lib/money';
import { getCustomerOrders } from '@ecommerce/commerce';
import { getDb } from '@ecommerce/db';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function CustomerOrdersPage() {
  const identity = await getServerCartIdentity();
  const list = await getCustomerOrders(getDb(), identity);

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <Link href="/" className="text-sm text-neutral-500 hover:underline">
            ← Back to Storefront
          </Link>
          <h1 className="mt-2 text-2xl font-bold">My Orders</h1>
        </div>
        <Link href="/cart" className="text-sm font-medium text-neutral-700 hover:underline">
          Cart →
        </Link>
      </div>

      {list.length === 0 ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-neutral-600">
          No orders found.
        </div>
      ) : (
        <div className="space-y-3">
          {list.map((order) => (
            <Link
              key={order.id}
              href={`/orders/${order.id}`}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-neutral-200 bg-white p-5 hover:border-neutral-400"
            >
              <div>
                <p className="font-semibold">{order.orderNumber}</p>
                <p className="text-xs text-neutral-500">
                  {order.createdAt.toISOString().slice(0, 10)} · Status: {order.status} · Payment:{' '}
                  {order.paymentStatus}
                </p>
              </div>
              <span className="font-bold">{formatInrFromPaise(order.totalPaise)}</span>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
