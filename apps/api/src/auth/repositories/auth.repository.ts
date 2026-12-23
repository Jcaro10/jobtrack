import type { StoredUser } from '../user.js';

export interface NewRefreshToken {
  tokenHash: string;
  expiresAt: Date;
}

/** Result of presenting a refresh token for rotation. */
export type RotationResult =
  | { kind: 'rotated'; userId: string }
  /** Unknown or expired token. */
  | { kind: 'invalid' }
  /** The token was already revoked (used before): its whole family is now revoked. */
  | { kind: 'reused' };

/** Persistence for users and their refresh tokens. */
export abstract class AuthRepository {
  /** Creates a user, or returns null when the email is already taken. */
  abstract createUser(email: string, passwordHash: string): Promise<StoredUser | null>;

  abstract findUserByEmail(email: string): Promise<StoredUser | null>;

  abstract findUserById(id: string): Promise<StoredUser | null>;

  /** Stores the first token of a new family (a new login). */
  abstract startFamily(userId: string, token: NewRefreshToken): Promise<void>;

  /**
   * Atomically revokes the presented token and stores `next` in its family. A token that was
   * already revoked revokes the whole family instead.
   */
  abstract rotate(tokenHash: string, next: NewRefreshToken, now: Date): Promise<RotationResult>;

  /** Revokes every live token in the family of the given token (logout). No-op if unknown. */
  abstract revokeFamily(tokenHash: string, now: Date): Promise<void>;
}
