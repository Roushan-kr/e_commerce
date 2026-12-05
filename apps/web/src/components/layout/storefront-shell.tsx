import { Button } from '@/components/ui/button';
import { Bell, LifeBuoy, Package, ShoppingBag, ShoppingCart, Store } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

export function StorefrontShell({
  brandName,
  isMerchantStorefront = false,
  brandColor,
  cartCount,
  children,
}: {
  brandName: string;
  isMerchantStorefront?: boolean;
  brandColor?: string;
  cartCount?: number;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-lg text-white shadow-2xs"
              style={{ backgroundColor: brandColor ?? '#18181b' }}
            >
              {isMerchantStorefront ? (
                <Store className="h-4 w-4" />
              ) : (
                <ShoppingBag className="h-4 w-4" />
              )}
            </div>
            <div>
              <span className="text-base font-bold tracking-tight">{brandName}</span>
              <span className="block text-[11px] text-muted-foreground">
                {isMerchantStorefront ? 'Official Storefront' : 'Multi-Vendor Marketplace'}
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-1.5 sm:gap-2">
            <Button variant="ghost" size="sm" asChild>
              <Link href="/orders" className="gap-1.5">
                <Package className="h-4 w-4" />
                <span className="hidden sm:inline">Orders</span>
              </Link>
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/support" className="gap-1.5">
                <LifeBuoy className="h-4 w-4" />
                <span className="hidden sm:inline">Support</span>
              </Link>
            </Button>
            <Button variant="ghost" size="icon" asChild aria-label="Notifications">
              <Link href="/notifications">
                <Bell className="h-4 w-4" />
              </Link>
            </Button>
            <Button variant="outline" size="sm" asChild className="gap-1.5">
              <Link href="/cart">
                <ShoppingCart className="h-4 w-4" />
                <span>Cart</span>
                {typeof cartCount === 'number' && cartCount > 0 && (
                  <span className="ml-0.5 rounded-full bg-primary px-1.5 py-0.2 text-[11px] font-semibold text-primary-foreground">
                    {cartCount}
                  </span>
                )}
              </Link>
            </Button>
            {!isMerchantStorefront && (
              <Button variant="default" size="sm" asChild className="hidden md:inline-flex">
                <Link href="/dashboard/login">Seller Portal</Link>
              </Button>
            )}
          </nav>
        </div>
      </header>

      <div className="flex-1">{children}</div>

      <footer className="border-t border-border bg-card py-8 text-sm text-muted-foreground">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
          <p className="font-medium text-foreground">{brandName}</p>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <Link href="/orders" className="hover:text-foreground">
              Track Orders
            </Link>
            <Link href="/support" className="hover:text-foreground">
              Customer Support
            </Link>
            <Link href="/dashboard/login" className="hover:text-foreground">
              Merchant Login
            </Link>
            <Link href="/admin/login" className="hover:text-foreground">
              Admin Console
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
