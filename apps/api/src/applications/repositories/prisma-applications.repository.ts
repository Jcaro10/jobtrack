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
  StatusChange,
} from '../application.js';
import { ApplicationsRepository } from './applications.repository.js';

/** Prisma error code for "the record to update or delete does not exist". */
const RECORD_NOT_FOUND = 'P2025';

/** ApplicationsRepository backed by PostgreSQL through Prisma. */
@Injectable()
export class PrismaApplicationsRepository extends ApplicationsRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(data: NewApplication): Promise<Application> {
    // A nested create runs both inserts in one transaction.
    const row = await this.prisma.application.create({
      data: {
        ...data,
        appliedAt: toDate(data.appliedAt),
        statusChanges: { create: { toStatus: data.status } },
      },
    });
    return toDomain(row);
  }

  async findAll(): Promise<Application[]> {
    const rows = await this.prisma.application.findMany({
      orderBy: [{ appliedAt: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map(toDomain);
  }

  async findById(id: string): Promise<Application | null> {
    const row = await this.prisma.application.findUnique({ where: { id } });
    return row ? toDomain(row) : null;
  }

  async update(id: string, changes: ApplicationChanges): Promise<Application | null> {
    const { appliedAt, ...rest } = changes;
    try {
      const row = await this.prisma.application.update({
        where: { id },
        data: { ...rest, ...(appliedAt !== undefined && { appliedAt: toDate(appliedAt) }) },
      });
      return toDomain(row);
    } catch (error) {
      if (isRecordNotFound(error)) return null;
      throw error;
    }
  }

  async delete(id: string): Promise<boolean> {
    try {
      await this.prisma.application.delete({ where: { id } });
      return true;
    } catch (error) {
      if (isRecordNotFound(error)) return false;
      throw error;
    }
  }

  async changeStatus(
    id: string,
    from: ApplicationStatus,
    to: ApplicationStatus,
  ): Promise<Application | null> {
    const row = await this.prisma.$transaction(async (tx) => {
      // Compare-and-set: PostgreSQL locks the row and re-checks `status`, so
      // only one of two concurrent changes from the same status succeeds.
      const { count } = await tx.application.updateMany({
        where: { id, status: from },
        data: { status: to },
      });
      if (count === 0) return null;

      await tx.statusChange.create({
        data: { applicationId: id, fromStatus: from, toStatus: to },
      });
      return tx.application.findUniqueOrThrow({ where: { id } });
    });
    return row ? toDomain(row) : null;
  }

  async findStatusHistory(id: string): Promise<StatusChange[] | null> {
    const application = await this.prisma.application.findUnique({
      where: { id },
      // `sequence` keeps insertion order even when two changes share a timestamp.
      select: { statusChanges: { orderBy: { sequence: 'asc' } } },
    });
    return application ? application.statusChanges.map(toStatusChange) : null;
  }
}

/** `YYYY-MM-DD` → Date at UTC midnight, matching the DATE column. */
function toDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

function toDomain(row: ApplicationRow): Application {
  return { ...row, appliedAt: row.appliedAt.toISOString().slice(0, 10) };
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
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === RECORD_NOT_FOUND;
}
