import { existsSync } from 'node:fs';
import path from 'node:path';
import type { NextConfig } from 'next';

const rootEnvPath = path.resolve(import.meta.dirname, '../../.env');
if (!process.env.DATABASE_URL && existsSync(rootEnvPath)) {
  process.loadEnvFile(rootEnvPath);
}

const nextConfig: NextConfig = {
  transpilePackages: [
    '@ecommerce/auth',
    '@ecommerce/commerce',
    '@ecommerce/config',
    '@ecommerce/db',
    '@ecommerce/ledger',
    '@ecommerce/notifications',
    '@ecommerce/payments',
    '@ecommerce/promotions',
    '@ecommerce/reviews',
    '@ecommerce/shipping',
    '@ecommerce/support',
    '@ecommerce/tax',
    '@ecommerce/tenancy',
  ],
};

export default nextConfig;
