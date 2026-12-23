import type {
  Application,
  ApplicationChanges,
  ApplicationStatus,
  NewApplication,
  ApplicationTimeline,
  StatusChange,
} from '../application.js';

/**
 * The owner of a new application does not exist, e.g. the user was deleted while their access
 * token was still valid (verifying it needs no database query, see ADR 0006).
 */
export class OwnerNotFoundError extends Error {
  constructor(readonly ownerId: string) {
    super(`User ${ownerId} not found`);
    this.name = 'OwnerNotFoundError';
  }
}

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
  /**
   * Also records the initial status in the history, atomically.
   * @throws OwnerNotFoundError when no user has the id `ownerId` (nothing is stored).
   */
  abstract create(ownerId: string, data: NewApplication): Promise<Application>;

  /** Most recently applied first. */
  abstract findAll(ownerId: string): Promise<Application[]>;

  abstract findById(ownerId: string, id: string): Promise<Application | null>;

  /**
   * Returns `null` when no application has that id or, if `expectedStatus` is given,
   * when its status is no longer that one.
   */
  abstract update(
    ownerId: string,
    id: string,
    changes: ApplicationChanges,
    expectedStatus?: ApplicationStatus,
  ): Promise<Application | null>;

  /** Returns `false` when no application has that id. Its history is removed too. */
  abstract delete(ownerId: string, id: string): Promise<boolean>;

  /**
   * Moves the application from `from` to `to`, replaces its follow-up date and appends the change to its
   * history, atomically. It only applies when the stored status is still
   * `from` (compare-and-set), so two concurrent requests cannot both win.
   * Returns `null` when no application has that id or its status is no longer `from`.
   */
  abstract changeStatus(
    ownerId: string,
    id: string,
    from: ApplicationStatus,
    to: ApplicationStatus,
    followUpAt?: string | null,
  ): Promise<Application | null>;

  /** Oldest change first. Returns `null` when no application has that id. */
  abstract findStatusHistory(ownerId: string, id: string): Promise<StatusChange[] | null>;

  /** The timeline of every application of the owner, in no particular order. */
  abstract findTimelines(ownerId: string): Promise<ApplicationTimeline[]>;
}
