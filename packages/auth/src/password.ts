import { timingSafeEqual } from 'node:crypto';
import { argon2id } from '@noble/hashes/argon2';
import { randomBytes } from '@noble/hashes/utils';

const ARGON2_PARAMS = {
  t: 2,
  m: 19456,
  p: 1,
  dkLen: 32,
} as const;

/**
 * Hashes a plaintext password using Argon2id with a random 16-byte salt.
 */
export function hashPassword(password: string): string {
  if (password.length < 8) {
    throw new Error('Password must be at least 8 characters long');
  }
  const salt = randomBytes(16);
  const hash = argon2id(password, salt, ARGON2_PARAMS);
  const saltB64 = Buffer.from(salt).toString('base64');
  const hashB64 = Buffer.from(hash).toString('base64');
  return `$argon2id$v=19$m=${ARGON2_PARAMS.m},t=${ARGON2_PARAMS.t},p=${ARGON2_PARAMS.p}$${saltB64}$${hashB64}`;
}

/**
 * Verifies a plaintext password against a stored Argon2id PHC string.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[1] !== 'argon2id' || parts[2] !== 'v=19') {
    return false;
  }

  const paramPart = parts[3] ?? '';
  const saltB64 = parts[4] ?? '';
  const hashB64 = parts[5] ?? '';

  const paramEntries = Object.fromEntries(
    paramPart.split(',').map((kv) => {
      const [k, v] = kv.split('=');
      return [k, Number(v)];
    }),
  );

  const m = paramEntries.m;
  const t = paramEntries.t;
  const p = paramEntries.p;
  if (!m || !t || !p || Number.isNaN(m) || Number.isNaN(t) || Number.isNaN(p)) {
    return false;
  }

  try {
    const salt = Buffer.from(saltB64, 'base64');
    const expected = Buffer.from(hashB64, 'base64');
    if (salt.length === 0 || expected.length === 0) {
      return false;
    }

    const derived = argon2id(password, salt, {
      m,
      t,
      p,
      dkLen: expected.length,
    });

    if (derived.length !== expected.length) {
      return false;
    }
    return timingSafeEqual(Buffer.from(derived), expected);
  } catch {
    return false;
  }
}
