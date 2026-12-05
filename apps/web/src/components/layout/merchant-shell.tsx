import { ConsoleShell, type NavGroup } from '@/components/layout/console-shell';
import { StatusBadge } from '@/components/shared/status-badge';
import type { ReactNode } from 'react';

const MERCHANT_NAV_GROUPS: NavGroup[] = [
  {
    label: 'Store',
    items: [
      { label: 'Overview', href: '/dashboard', icon: 'overview', exact: true },
      { label: 'Products', href: '/dashboard/products', icon: 'products' },
      { label: 'Orders', href: '/dashboard/orders', icon: 'orders' },
      { label: 'Promotions', href: '/dashboard/promotions', icon: 'promotions' },
      { label: 'Reviews', href: '/dashboard/reviews', icon: 'reviews' },
    ],
  },
  {
    label: 'Fulfillment',
    items: [
      { label: 'Shipping', href: '/dashboard/shipping', icon: 'shipping' },
      { label: 'Pickup Addresses', href: '/dashboard/settings/pickup-addresses', icon: 'pickup' },
    ],
  },
  {
    label: 'Finance & Tax',
    items: [
      { label: 'Ledger & Payables', href: '/dashboard/ledger', icon: 'ledger' },
      { label: 'Tax & Invoices', href: '/dashboard/tax', icon: 'tax' },
    ],
  },
  {
    label: 'Account',
    items: [
      { label: 'Support', href: '/dashboard/support', icon: 'support' },
      { label: 'Notifications', href: '/dashboard/notifications', icon: 'notifications' },
      { label: 'Store Settings', href: '/dashboard/settings', icon: 'settings', exact: true },
    ],
  },
];

export function MerchantShell({
  user,
  membership,
  storeUrl,
  children,
}: {
  user: { name: string; email: string };
  membership: { merchantName: string; merchantStatus: string; role: string };
  storeUrl?: string;
  children: ReactNode;
}) {
  return (
    <ConsoleShell
      brandTitle={membership.merchantName}
      brandSubtitle="Merchant Workspace"
      brandHref="/dashboard"
      navGroups={MERCHANT_NAV_GROUPS}
      userName={user.name}
      userEmail={user.email}
      roleLabel={membership.role.replace(/_/g, ' ')}
      logoutRedirect="/dashboard/login"
      headerBadge={<StatusBadge status={membership.merchantStatus} />}
      externalLink={storeUrl ? { label: 'View Storefront', href: storeUrl } : undefined}
    >
      {children}
    </ConsoleShell>
  );
}
