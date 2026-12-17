import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  Application,
  ApplicationChanges,
  ApplicationStatus,
  NewApplication,
  StatusChange,
} from './application.js';
import { type ApplicationView, toApplicationView } from './application-view.js';
import { ApplicationsRepository } from './repositories/applications.repository.js';
import { InvalidStatusTransitionError, statusStateOf } from './status/application-status-state.js';

/**
 * Business logic for job applications. Knows nothing about HTTP or Prisma.
 * Every application it returns carries `allowedNext` (see {@link ApplicationView}).
 */
@Injectable()
export class ApplicationsService {
  constructor(private readonly repository: ApplicationsRepository) {}

  async create(data: NewApplication): Promise<ApplicationView> {
    return toApplicationView(await this.repository.create(data));
  }

  async findAll(): Promise<ApplicationView[]> {
    return (await this.repository.findAll()).map(toApplicationView);
  }

  async findOne(id: string): Promise<ApplicationView> {
    return toApplicationView(await this.findStored(id));
  }

  async update(id: string, changes: ApplicationChanges): Promise<ApplicationView> {
    const application = await this.repository.update(id, changes);
    if (!application) throw notFound(id);
    return toApplicationView(application);
  }

  async remove(id: string): Promise<void> {
    const deleted = await this.repository.delete(id);
    if (!deleted) throw notFound(id);
  }

  /**
   * Moves the application to `status` when the pipeline allows it
   * (State pattern) and records the change in its history.
   */
  async changeStatus(id: string, status: ApplicationStatus): Promise<ApplicationView> {
    const current = await this.findStored(id);
    try {
      statusStateOf(current.status).transitionTo(status);
    } catch (error) {
      if (error instanceof InvalidStatusTransitionError) {
        throw new ConflictException(error.message);
      }
      throw error;
    }

    const changed = await this.repository.changeStatus(id, current.status, status);
    if (changed) return toApplicationView(changed);

    // The compare-and-set failed: the application was deleted or another
    // request changed its status after we read it.
    await this.findStored(id);
    throw new ConflictException(
      `Application ${id} status changed while processing the request; try again`,
    );
  }

  async statusHistory(id: string): Promise<StatusChange[]> {
    const history = await this.repository.findStatusHistory(id);
    if (!history) throw notFound(id);
    return history;
  }

  private async findStored(id: string): Promise<Application> {
    const application = await this.repository.findById(id);
    if (!application) throw notFound(id);
    return application;
  }
}

function notFound(id: string): NotFoundException {
  return new NotFoundException(`Application ${id} not found`);
}
