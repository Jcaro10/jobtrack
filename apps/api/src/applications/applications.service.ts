import { Injectable, NotFoundException } from '@nestjs/common';
import type { Application, ApplicationChanges, NewApplication } from './application.js';
import { ApplicationsRepository } from './repositories/applications.repository.js';

/** Business logic for job applications. Knows nothing about HTTP or Prisma. */
@Injectable()
export class ApplicationsService {
  constructor(private readonly repository: ApplicationsRepository) {}

  create(data: NewApplication): Promise<Application> {
    return this.repository.create(data);
  }

  findAll(): Promise<Application[]> {
    return this.repository.findAll();
  }

  async findOne(id: string): Promise<Application> {
    const application = await this.repository.findById(id);
    if (!application) throw notFound(id);
    return application;
  }

  async update(id: string, changes: ApplicationChanges): Promise<Application> {
    const application = await this.repository.update(id, changes);
    if (!application) throw notFound(id);
    return application;
  }

  async remove(id: string): Promise<void> {
    const deleted = await this.repository.delete(id);
    if (!deleted) throw notFound(id);
  }
}

function notFound(id: string): NotFoundException {
  return new NotFoundException(`Application ${id} not found`);
}
