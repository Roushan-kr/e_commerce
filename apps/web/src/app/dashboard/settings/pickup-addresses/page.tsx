import { requireMerchantPage } from '@/lib/auth';
import { getDb } from '@ecommerce/db';
import { listMerchantPickupAddresses } from '@ecommerce/shipping';
import Link from 'next/link';
import { PickupAddressForm } from './pickup-address-form';

export const dynamic = 'force-dynamic';

export default async function PickupAddressesPage() {
  const { membership } = await requireMerchantPage();
  const addresses = await listMerchantPickupAddresses(getDb(), membership.merchantId);

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <div className="mb-6">
        <Link href="/dashboard" className="text-sm text-neutral-500 hover:underline">
          ← Back to Dashboard
        </Link>
        <h1 className="mt-2 text-2xl font-bold">Pickup Addresses</h1>
      </div>

      <div className="space-y-6">
        <div className="space-y-3">
          {addresses.length === 0 ? (
            <p className="text-sm text-neutral-600">No pickup addresses configured yet.</p>
          ) : (
            addresses.map((addr) => (
              <div
                key={addr.id}
                className="flex items-center justify-between rounded-xl border border-neutral-200 bg-white p-5 text-sm"
              >
                <div>
                  <p className="font-semibold">
                    {addr.contactName} ({addr.contactPhone})
                    {addr.isDefault && (
                      <span className="ml-2 rounded bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800">
                        Default
                      </span>
                    )}
                  </p>
                  <p className="text-neutral-600">
                    {addr.addressLine1}, {addr.city}, {addr.state} {addr.postalCode}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>

        <PickupAddressForm />
      </div>
    </main>
  );
}
