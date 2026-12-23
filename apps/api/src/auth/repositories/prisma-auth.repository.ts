import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { StoredUser } from '../user.js';
import { AuthRepository, type NewRefreshToken, type RotationResult } from './auth.repository.js';

/** Prisma error code for "unique constraint failed". */
const UNIQUE_VIOLATION = 'P2002';

const userFields = { id: true, email: true, passwordHash: true, createdAt: true } as const;

/** AuthRepository backed by PostgreSQL through Prisma. */
@Injectable()
export class PrismaAuthRepository extends AuthRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async createUser(email: string, passwordHash: string): Promise<StoredUser | null> {
    try {
      return await this.prisma.user.create({ data: { email, passwordHash }, select: userFields });
    } catch (error) {
      // The unique index decides, so two concurrent sign-ups cannot both win.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === UNIQUE_VIOLATION
      ) {
        return null;
      }
      throw error;
    }
  }

  findUserByEmail(email: string): Promise<StoredUser | null> {
    return this.prisma.user.findUnique({ where: { email }, select: userFields });
  }

  findUserById(id: string): Promise<StoredUser | null> {
    return this.prisma.user.findUnique({ where: { id }, select: userFields });
  }

  async startFamily(userId: string, token: NewRefreshToken): Promise<void> {
    await this.prisma.refreshToken.create({ data: { userId, familyId: randomUUID(), ...token } });
  }

  rotate(tokenHash: string, next: NewRefreshToken, now: Date): Promise<RotationResult> {
    return this.prisma.$transaction(async (tx): Promise<RotationResult> => {
      const current = await tx.refreshToken.findUnique({ where: { tokenHash } });
      if (!current) return { kind: 'invalid' };

      // Compare-and-set: only one request can revoke a live token. A concurrent or later
      // request with the same token finds it revoked and is treated as reuse.
      const claimed = await tx.refreshToken.updateMany({
        where: { id: current.id, revokedAt: null },
        data: { revokedAt: now },
      });
      if (claimed.count === 0) {
        await tx.refreshToken.updateMany({
          where: { familyId: current.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return { kind: 'reused' };
      }
      if (current.expiresAt <= now) return { kind: 'invalid' };

      await tx.refreshToken.create({
        data: { userId: current.userId, familyId: current.familyId, ...next },
      });
      return { kind: 'rotated', userId: current.userId };
    });
  }

  async revokeFamily(tokenHash: string, now: Date): Promise<void> {
    const token = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (!token) return;
    await this.prisma.refreshToken.updateMany({
      where: { familyId: token.familyId, revokedAt: null },
      data: { revokedAt: now },
    });
  }
}
