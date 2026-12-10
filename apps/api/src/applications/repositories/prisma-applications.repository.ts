import { Injectable } from '@nestjs/common';
import { Prisma, type Application as ApplicationRow } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { Application, ApplicationChanges, NewApplication } from '../application.js';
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
    const row = await this.prisma.application.create({
      data: { ...data, appliedAt: toDate(data.appliedAt) },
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
}

/** `YYYY-MM-DD` → Date at UTC midnight, matching the DATE column. */
function toDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

function toDomain(row: ApplicationRow): Application {
  return { ...row, appliedAt: row.appliedAt.toISOString().slice(0, 10) };
}

function isRecordNotFound(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === RECORD_NOT_FOUND;
}
