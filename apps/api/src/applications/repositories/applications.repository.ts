import type { Application, ApplicationChanges, NewApplication } from '../application.js';

/**
 * Persistence contract for applications (Repository pattern).
 *
 * The service depends on this abstraction, not on Prisma. An abstract class is
 * used instead of an interface because it also works as Nest's injection token.
 */
export abstract class ApplicationsRepository {
  abstract create(data: NewApplication): Promise<Application>;

  /** Most recently applied first. */
  abstract findAll(): Promise<Application[]>;

  abstract findById(id: string): Promise<Application | null>;

  /** Returns `null` when no application has that id. */
  abstract update(id: string, changes: ApplicationChanges): Promise<Application | null>;

  /** Returns `false` when no application has that id. */
  abstract delete(id: string): Promise<boolean>;
}
