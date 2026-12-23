import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { AUTHENTICATION_REQUIRED } from '../auth/jwt-auth.guard.js';
import type {
  Application,
  ApplicationChanges,
  ApplicationStatus,
  NewApplication,
  StatusChange,
} from './application.js';
import { type ApplicationView, toApplicationView } from './application-view.js';
import {
  ApplicationsRepository,
  OwnerNotFoundError,
} from './repositories/applications.repository.js';
import { InvalidStatusTransitionError, statusStateOf } from './status/application-status-state.js';

/**
 * Business logic for job applications. Knows nothing about HTTP or Prisma.
 * Every application it returns carries `allowedNext` (see {@link ApplicationView}).
 * Every method acts on behalf of `ownerId`; other users' applications are reported as not found.
 */
@Injectable()
export class ApplicationsService {
  constructor(private readonly repository: ApplicationsRepository) {}

  async create(ownerId: string, data: NewApplication): Promise<ApplicationView> {
    try {
      return toApplicationView(await this.repository.create(ownerId, data));
    } catch (error) {
      // A still-valid access token whose user was deleted: the session is no longer valid.
      if (error instanceof OwnerNotFoundError) {
        throw new UnauthorizedException(AUTHENTICATION_REQUIRED);
      }
      throw error;
    }
  }

  async findAll(ownerId: string): Promise<ApplicationView[]> {
    return (await this.repository.findAll(ownerId)).map(toApplicationView);
  }

  async findOne(ownerId: string, id: string): Promise<ApplicationView> {
    return toApplicationView(await this.findStored(ownerId, id));
  }

  async update(ownerId: string, id: string, changes: ApplicationChanges): Promise<ApplicationView> {
    const application = await this.repository.update(ownerId, id, changes);
    if (!application) throw notFound(id);
    return toApplicationView(application);
  }

  async remove(ownerId: string, id: string): Promise<void> {
    const deleted = await this.repository.delete(ownerId, id);
    if (!deleted) throw notFound(id);
  }

  /**
   * Moves the application to `status` when the pipeline allows it
   * (State pattern) and records the change in its history.
   */
  async changeStatus(
    ownerId: string,
    id: string,
    status: ApplicationStatus,
  ): Promise<ApplicationView> {
    const current = await this.findStored(ownerId, id);
    try {
      statusStateOf(current.status).transitionTo(status);
    } catch (error) {
      if (error instanceof InvalidStatusTransitionError) {
        throw new ConflictException(error.message);
      }
      throw error;
    }

    const changed = await this.repository.changeStatus(ownerId, id, current.status, status);
    if (changed) return toApplicationView(changed);

    // The compare-and-set failed: the application was deleted or another
    // request changed its status after we read it.
    await this.findStored(ownerId, id);
    throw new ConflictException(
      `Application ${id} status changed while processing the request; try again`,
    );
  }

  async statusHistory(ownerId: string, id: string): Promise<StatusChange[]> {
    const history = await this.repository.findStatusHistory(ownerId, id);
    if (!history) throw notFound(id);
    return history;
  }

  private async findStored(ownerId: string, id: string): Promise<Application> {
    const application = await this.repository.findById(ownerId, id);
    if (!application) throw notFound(id);
    return application;
  }
}

function notFound(id: string): NotFoundException {
  return new NotFoundException(`Application ${id} not found`);
}
