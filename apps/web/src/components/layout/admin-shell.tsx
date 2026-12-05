import { ConsoleShell, type NavGroup } from '@/components/layout/console-shell';
import type { ReactNode } from 'react';

const ADMIN_NAV_GROUPS: NavGroup[] = [
  {
    label: 'Operations',
    items: [
      { label: 'Overview', href: '/admin', icon: 'overview', exact: true },
      { label: 'Merchants', href: '/admin/merchants', icon: 'merchants' },
      { label: 'Promotions', href: '/admin/promotions', icon: 'promotions' },
      { label: 'Reviews', href: '/admin/reviews', icon: 'reviews' },
    ],
  },
  {
    label: 'Finance & Compliance',
    items: [
      { label: 'Ledger', href: '/admin/ledger', icon: 'ledger' },
      { label: 'Tax & Compliance', href: '/admin/tax', icon: 'tax' },
    ],
  },
  {
    label: 'Support & Comms',
    items: [
      { label: 'Support', href: '/admin/support', icon: 'support' },
      { label: 'Notifications', href: '/admin/notifications', icon: 'notifications' },
    ],
  },
];

export function AdminShell({
  user,
  children,
}: {
  user: { name: string; email: string };
  children: ReactNode;
}) {
  return (
    <ConsoleShell
      brandTitle="Platform Admin"
      brandSubtitle="Operations Console"
      brandHref="/admin"
      navGroups={ADMIN_NAV_GROUPS}
      userName={user.name}
      userEmail={user.email}
      roleLabel="Platform Owner"
      logoutRedirect="/admin/login"
    >
      {children}
    </ConsoleShell>
  );
}
