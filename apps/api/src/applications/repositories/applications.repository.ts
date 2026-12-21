import type {
  Application,
  ApplicationChanges,
  ApplicationStatus,
  NewApplication,
  StatusChange,
} from '../application.js';

/**
 * Persistence contract for applications (Repository pattern).
 *
 * The service depends on this abstraction, not on Prisma. An abstract class is
 * used instead of an interface because it also works as Nest's injection token.
 *
 * Every method is scoped by `ownerId`: an application of another user behaves exactly like
 * one that does not exist.
 */
export abstract class ApplicationsRepository {
  /** Also records the initial status in the history, atomically. */
  abstract create(ownerId: string, data: NewApplication): Promise<Application>;

  /** Most recently applied first. */
  abstract findAll(ownerId: string): Promise<Application[]>;

  abstract findById(ownerId: string, id: string): Promise<Application | null>;

  /** Returns `null` when no application has that id. */
  abstract update(
    ownerId: string,
    id: string,
    changes: ApplicationChanges,
  ): Promise<Application | null>;

  /** Returns `false` when no application has that id. Its history is removed too. */
  abstract delete(ownerId: string, id: string): Promise<boolean>;

  /**
   * Moves the application from `from` to `to` and appends the change to its
   * history, atomically. It only applies when the stored status is still
   * `from` (compare-and-set), so two concurrent requests cannot both win.
   * Returns `null` when no application has that id or its status is no longer `from`.
   */
  abstract changeStatus(
    ownerId: string,
    id: string,
    from: ApplicationStatus,
    to: ApplicationStatus,
  ): Promise<Application | null>;

  /** Oldest change first. Returns `null` when no application has that id. */
  abstract findStatusHistory(ownerId: string, id: string): Promise<StatusChange[] | null>;
}
