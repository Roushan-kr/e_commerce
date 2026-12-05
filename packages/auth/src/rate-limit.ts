export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  consume(key: string): Promise<RateLimitResult>;
  reset(key: string): Promise<void>;
}

interface Bucket {
  count: number;
  resetAtMs: number;
}

/**
 * Local in-memory sliding-window rate limiter for development and tests.
 */
export class InMemoryRateLimiter implements RateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  constructor(
    private readonly maxAttempts: number = 10,
    private readonly windowMs: number = 15 * 60 * 1000,
  ) {}

  async consume(key: string): Promise<RateLimitResult> {
    const now = Date.now();
    const existing = this.buckets.get(key);

    if (!existing || existing.resetAtMs <= now) {
      this.buckets.set(key, { count: 1, resetAtMs: now + this.windowMs });
      return {
        allowed: true,
        remaining: Math.max(0, this.maxAttempts - 1),
        retryAfterSeconds: Math.ceil(this.windowMs / 1000),
      };
    }

    if (existing.count >= this.maxAttempts) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAtMs - now) / 1000)),
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, this.maxAttempts - existing.count),
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAtMs - now) / 1000)),
    };
  }

  async reset(key: string): Promise<void> {
    this.buckets.delete(key);
  }
}

/**
 * Cloudflare Workers-compatible shared rate limiter backed by Upstash Redis REST API.
 * Uses atomic INCR + PEXPIRE pipeline over HTTPS (no TCP sockets required).
 */
export class UpstashRedisRestRateLimiter implements RateLimiter {
  constructor(
    private readonly restUrl: string,
    private readonly restToken: string,
    private readonly prefix: string,
    private readonly maxAttempts: number,
    private readonly windowMs: number,
  ) {}

  private buildKey(key: string): string {
    return `rl:${this.prefix}:${key}`;
  }

  async consume(key: string): Promise<RateLimitResult> {
    const redisKey = this.buildKey(key);
    const windowSec = Math.max(1, Math.ceil(this.windowMs / 1000));

    const res = await fetch(`${this.restUrl.replace(/\/$/, '')}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.restToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', redisKey],
        ['EXPIRE', redisKey, String(windowSec), 'NX'],
        ['TTL', redisKey],
      ]),
    });

    if (!res.ok) {
      throw new Error(`Rate limiter backend error: ${res.status}`);
    }

    const data = (await res.json()) as Array<{ result?: number }>;
    const count = Number(data[0]?.result ?? 1);
    const ttl = Math.max(1, Number(data[2]?.result ?? windowSec));

    if (count > this.maxAttempts) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: ttl,
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.maxAttempts - count),
      retryAfterSeconds: ttl,
    };
  }

  async reset(key: string): Promise<void> {
    const redisKey = this.buildKey(key);
    await fetch(`${this.restUrl.replace(/\/$/, '')}/del/${encodeURIComponent(redisKey)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.restToken}`,
      },
    });
  }
}

export function createRateLimiter(
  prefix: string,
  maxAttempts: number,
  windowMs: number,
): RateLimiter {
  const restUrl = process.env.UPSTASH_REDIS_REST_URL;
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (restUrl && restToken) {
    return new UpstashRedisRestRateLimiter(restUrl, restToken, prefix, maxAttempts, windowMs);
  }
  return new InMemoryRateLimiter(maxAttempts, windowMs);
}

export const loginRateLimiter: RateLimiter = createRateLimiter('login', 10, 15 * 60 * 1000);
export const registerRateLimiter: RateLimiter = createRateLimiter('register', 5, 15 * 60 * 1000);
export const passwordResetRateLimiter: RateLimiter = createRateLimiter('pw_reset', 5, 15 * 60 * 1000);
export const couponRateLimiter: RateLimiter = createRateLimiter('coupon', 20, 5 * 60 * 1000);
export const checkoutRateLimiter: RateLimiter = createRateLimiter('checkout', 15, 5 * 60 * 1000);
export const paymentRateLimiter: RateLimiter = createRateLimiter('payment', 15, 5 * 60 * 1000);
export const reviewRateLimiter: RateLimiter = createRateLimiter('review', 10, 15 * 60 * 1000);
export const supportRateLimiter: RateLimiter = createRateLimiter('support', 10, 15 * 60 * 1000);
export const searchRateLimiter: RateLimiter = createRateLimiter('search', 60, 60 * 1000);
export const webhookRateLimiter: RateLimiter = createRateLimiter('webhook', 120, 60 * 1000);
