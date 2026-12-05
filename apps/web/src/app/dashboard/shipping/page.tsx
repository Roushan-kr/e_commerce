import { MerchantShell } from '@/components/layout/merchant-shell';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { requireMerchantPage } from '@/lib/auth';
import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import { listMerchantShipments } from '@ecommerce/shipping';
import { Truck } from 'lucide-react';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function MerchantShippingPage() {
  const { session, membership } = await requireMerchantPage();
  const env = getEnv();
  const rows = await listMerchantShipments(getDb(), membership.merchantId);
  const storeUrl = `${env.DEFAULT_STORE_PROTOCOL}://${membership.merchantSlug}.${env.ROOT_DOMAIN}`;

  return (
    <MerchantShell user={session.user} membership={membership} storeUrl={storeUrl}>
      <PageHeader
        title={`Shipments (${rows.length})`}
        description="Track AWBs, schedule pickups, download shipping labels, and resolve NDRs."
        breadcrumbs={[{ label: 'Overview', href: '/dashboard' }, { label: 'Shipping' }]}
        actions={
          <Button variant="outline" asChild>
            <Link href="/dashboard/settings/pickup-addresses">Pickup Addresses</Link>
          </Button>
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={Truck}
          title="No shipments created yet"
          description="Open any paid order under Orders to calculate rates and create a shipment."
          action={
            <Button asChild>
              <Link href="/dashboard/orders">Go to Orders</Link>
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Suborder</TableHead>
                <TableHead>Courier</TableHead>
                <TableHead>AWB</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ shipment, merchantOrderNumber }) => (
                <TableRow key={shipment.id}>
                  <TableCell className="font-mono text-xs font-medium">
                    {merchantOrderNumber}
                  </TableCell>
                  <TableCell>{shipment.courierName ?? shipment.provider}</TableCell>
                  <TableCell className="font-mono text-xs">{shipment.awbCode ?? 'Pending'}</TableCell>
                  <TableCell>
                    <StatusBadge status={shipment.status} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/dashboard/shipping/${shipment.id}`}>Manage</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </MerchantShell>
  );
}
