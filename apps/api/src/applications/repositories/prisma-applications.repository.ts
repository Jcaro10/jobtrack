import { Injectable } from '@nestjs/common';
import {
  Prisma,
  type Application as ApplicationRow,
  type StatusChange as StatusChangeRow,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type {
  Application,
  ApplicationChanges,
  ApplicationStatus,
  NewApplication,
  ApplicationTimeline,
  StatusChange,
} from '../application.js';
import { ApplicationsRepository, OwnerNotFoundError } from './applications.repository.js';

/** Prisma error code for "the record to update or delete does not exist". */
const RECORD_NOT_FOUND = 'P2025';
/** Prisma error code for "foreign key constraint failed". */
const FOREIGN_KEY_VIOLATION = 'P2003';

/** ApplicationsRepository backed by PostgreSQL through Prisma. */
@Injectable()
export class PrismaApplicationsRepository extends ApplicationsRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(ownerId: string, data: NewApplication): Promise<Application> {
    try {
      // A nested create runs both inserts in one transaction.
      const row = await this.prisma.application.create({
        data: {
          ...data,
          userId: ownerId,
          appliedAt: toDate(data.appliedAt),
          followUpAt: toDateOrNull(data.followUpAt),
          statusChanges: { create: { toStatus: data.status } },
        },
      });
      return toDomain(row);
    } catch (error) {
      // The only foreign key this insert can break is user_id: the history row points at the
      // application created in the same transaction.
      if (hasCode(error, FOREIGN_KEY_VIOLATION)) throw new OwnerNotFoundError(ownerId);
      throw error;
    }
  }

  async findAll(ownerId: string): Promise<Application[]> {
    const rows = await this.prisma.application.findMany({
      where: { userId: ownerId },
      orderBy: [{ appliedAt: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map(toDomain);
  }

  async findById(ownerId: string, id: string): Promise<Application | null> {
    const row = await this.prisma.application.findUnique({ where: { id, userId: ownerId } });
    return row ? toDomain(row) : null;
  }

  async update(
    ownerId: string,
    id: string,
    changes: ApplicationChanges,
    expectedStatus?: ApplicationStatus,
  ): Promise<Application | null> {
    const { appliedAt, followUpAt, ...rest } = changes;
    try {
      // Non-unique fields next to the id narrow the match (undefined ones are ignored);
      // no match → P2025 → null.
      const row = await this.prisma.application.update({
        where: { id, userId: ownerId, status: expectedStatus },
        data: {
          ...rest,
          ...(appliedAt !== undefined && { appliedAt: toDate(appliedAt) }),
          ...(followUpAt !== undefined && { followUpAt: toDateOrNull(followUpAt) }),
        },
      });
      return toDomain(row);
    } catch (error) {
      if (isRecordNotFound(error)) return null;
      throw error;
    }
  }

  async delete(ownerId: string, id: string): Promise<boolean> {
    try {
      await this.prisma.application.delete({ where: { id, userId: ownerId } });
      return true;
    } catch (error) {
      if (isRecordNotFound(error)) return false;
      throw error;
    }
  }

  async changeStatus(
    ownerId: string,
    id: string,
    from: ApplicationStatus,
    to: ApplicationStatus,
    followUpAt: string | null = null,
  ): Promise<Application | null> {
    const row = await this.prisma.$transaction(async (tx) => {
      // Compare-and-set: PostgreSQL locks the row and re-checks `status`, so
      // only one of two concurrent changes from the same status succeeds.
      const { count } = await tx.application.updateMany({
        where: { id, userId: ownerId, status: from },
        data: { status: to, followUpAt: toDateOrNull(followUpAt) },
      });
      if (count === 0) return null;

      await tx.statusChange.create({
        data: { applicationId: id, fromStatus: from, toStatus: to },
      });
      return tx.application.findUniqueOrThrow({ where: { id } });
    });
    return row ? toDomain(row) : null;
  }

  async findStatusHistory(ownerId: string, id: string): Promise<StatusChange[] | null> {
    const application = await this.prisma.application.findUnique({
      where: { id, userId: ownerId },
      // `sequence` keeps insertion order even when two changes share a timestamp.
      select: { statusChanges: { orderBy: { sequence: 'asc' } } },
    });
    return application ? application.statusChanges.map(toStatusChange) : null;
  }

  async findTimelines(ownerId: string): Promise<ApplicationTimeline[]> {
    const rows = await this.prisma.application.findMany({
      where: { userId: ownerId },
      select: {
        source: true,
        appliedAt: true,
        statusChanges: {
          select: { toStatus: true, changedAt: true },
          orderBy: { sequence: 'asc' },
        },
      },
    });
    return rows.map(({ source, appliedAt, statusChanges }) => ({
      source,
      appliedAt: toDay(appliedAt),
      changes: statusChanges.map(({ toStatus, changedAt }) => ({ to: toStatus, changedAt })),
    }));
  }
}

/** `YYYY-MM-DD` → Date at UTC midnight, matching the DATE column. */
function toDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

function toDateOrNull(day: string | null | undefined): Date | null {
  return day ? toDate(day) : null;
}

/** Date from a DATE column → `YYYY-MM-DD`. */
function toDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** The owner stays in the database: it is a query scope, not part of what the API returns. */
function toDomain({ userId: _owner, ...row }: ApplicationRow): Application {
  return {
    ...row,
    appliedAt: toDay(row.appliedAt),
    followUpAt: row.followUpAt && toDay(row.followUpAt),
  };
}

function toStatusChange(row: StatusChangeRow): StatusChange {
  return {
    id: row.id,
    applicationId: row.applicationId,
    from: row.fromStatus,
    to: row.toStatus,
    changedAt: row.changedAt,
  };
}

function isRecordNotFound(error: unknown): boolean {
  return hasCode(error, RECORD_NOT_FOUND);
}

function hasCode(error: unknown, code: string): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}
