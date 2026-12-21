import { createHash, randomBytes } from 'node:crypto';

/** A new opaque refresh token: 256 random bits, URL-safe. */
export function generateRefreshToken(): string {
  return randomBytes(32).toString('base64url');
}

/**
 * The value stored in the database. A fast hash is enough here (unlike passwords) because the
 * token is random and long, so it cannot be guessed; it only protects tokens if the DB leaks.
 */
export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
