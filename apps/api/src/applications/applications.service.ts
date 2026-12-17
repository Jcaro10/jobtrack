import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  Application,
  ApplicationChanges,
  ApplicationStatus,
  NewApplication,
  StatusChange,
} from './application.js';
import { ApplicationsRepository } from './repositories/applications.repository.js';
import { InvalidStatusTransitionError, statusStateOf } from './status/application-status-state.js';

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

  /**
   * Moves the application to `status` when the pipeline allows it
   * (State pattern) and records the change in its history.
   */
  async changeStatus(id: string, status: ApplicationStatus): Promise<Application> {
    const current = await this.findOne(id);
    try {
      statusStateOf(current.status).transitionTo(status);
    } catch (error) {
      if (error instanceof InvalidStatusTransitionError) {
        throw new ConflictException(error.message);
      }
      throw error;
    }

    const changed = await this.repository.changeStatus(id, current.status, status);
    if (changed) return changed;

    // The compare-and-set failed: the application was deleted or another
    // request changed its status after we read it.
    await this.findOne(id);
    throw new ConflictException(
      `Application ${id} status changed while processing the request; try again`,
    );
  }

  async statusHistory(id: string): Promise<StatusChange[]> {
    const history = await this.repository.findStatusHistory(id);
    if (!history) throw notFound(id);
    return history;
  }
}

function notFound(id: string): NotFoundException {
  return new NotFoundException(`Application ${id} not found`);
}
