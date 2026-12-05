import { getEnv } from '@ecommerce/config';
import { getDb } from '@ecommerce/db';
import {
  getMarketplaceProducts,
  getMerchantProducts,
  resolveTenantByHost,
} from '@ecommerce/tenancy';
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  const env = getEnv();
  const db = getDb();

  const tenant = await resolveTenantByHost(host, db, env.ROOT_DOMAIN);

  if (tenant.mode === 'not_found') {
    return NextResponse.json(
      { error: 'NOT_FOUND', reason: tenant.reason },
      { status: 404 },
    );
  }

  if (tenant.mode === 'merchant') {
    const items = await getMerchantProducts(db, tenant.merchant.id);
    return NextResponse.json({
      mode: 'merchant',
      merchant: {
        id: tenant.merchant.id,
        name: tenant.merchant.name,
        slug: tenant.merchant.slug,
      },
      products: items,
    });
  }

  const items = await getMarketplaceProducts(db);
  return NextResponse.json({
    mode: 'marketplace',
    products: items,
  });
}
