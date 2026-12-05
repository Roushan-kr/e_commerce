import { z } from 'zod';

export const RESERVED_SUBDOMAINS = new Set([
  'www',
  'admin',
  'api',
  'dashboard',
  'app',
  'auth',
  'mail',
  'support',
  'static',
  'assets',
]);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_NAME: z.string().min(1).default('CommercePlatform'),
  APP_URL: z.string().url().default('http://localhost:3000'),
  ROOT_DOMAIN: z.string().min(1).default('localhost:3000'),
  DEFAULT_STORE_PROTOCOL: z.enum(['http', 'https']).default('http'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  REDIS_URL: z.string().optional(),
  AUTH_SECRET: z.string().min(16).optional(),
  PAYMENT_PROVIDER: z.enum(['mock', 'cashfree']).default('mock'),
  MOCK_WEBHOOK_SECRET: z.string().min(8).default('dev_mock_webhook_secret'),
  CASHFREE_ENV: z.enum(['sandbox', 'production']).default('sandbox'),
  CASHFREE_APP_ID: z.string().optional(),
  CASHFREE_SECRET_KEY: z.string().optional(),
  CASHFREE_WEBHOOK_SECRET: z.string().optional(),
  SHIPPING_PROVIDER: z.enum(['mock', 'shiprocket']).default('mock'),
  MOCK_SHIPPING_WEBHOOK_SECRET: z.string().min(8).default('dev_mock_shipping_secret'),
  SHIPROCKET_ENVIRONMENT: z.enum(['sandbox', 'production']).default('sandbox'),
  SHIPROCKET_EMAIL: z.string().optional(),
  SHIPROCKET_PASSWORD: z.string().optional(),
  SHIPROCKET_WEBHOOK_SECRET: z.string().optional(),
  SUPPORT_EMAIL: z.string().email().default('support@example.com'),
  SUPPORT_PHONE: z.string().default('+91-80-0000-0000'),
  GRIEVANCE_OFFICER_NAME: z.string().default('Grievance Officer'),
  GRIEVANCE_OFFICER_EMAIL: z.string().email().default('grievance@example.com'),
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

/**
 * Validates and returns server-side environment configuration.
 * Fails fast on missing or invalid required variables.
 */
export function getEnv(): Env {
  if (cachedEnv) {
    return cachedEnv;
  }

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}

export function resetEnvCacheForTests(): void {
  cachedEnv = null;
}

export * from './jobs.js';
export * from './observability.js';
