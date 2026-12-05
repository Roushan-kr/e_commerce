import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Store } from 'lucide-react';
import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-md text-center">
        <CardContent className="p-8">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Store className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold">404 — Storefront Not Found</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            The requested storefront, product, or page could not be found.
          </p>
          <Button asChild className="mt-6">
            <Link href="/">Go Home</Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
