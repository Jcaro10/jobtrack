import { randomUUID } from 'node:crypto';
import type {
  Application,
  ApplicationChanges,
  ApplicationStatus,
  NewApplication,
  ApplicationTimeline,
  StatusChange,
} from '../application.js';
import { ApplicationsRepository } from './applications.repository.js';

/** Repository kept in memory; used by unit tests so they need no database. */
export class InMemoryApplicationsRepository extends ApplicationsRepository {
  private readonly applications = new Map<string, Application>();
  private readonly history = new Map<string, StatusChange[]>();
  private readonly owners = new Map<string, string>();

  /** The stored application when it exists and belongs to `ownerId`. */
  private owned(ownerId: string, id: string): Application | undefined {
    return this.owners.get(id) === ownerId ? this.applications.get(id) : undefined;
  }

  /** Users are not stored here, so every owner is accepted (never throws OwnerNotFoundError). */
  create(ownerId: string, data: NewApplication): Promise<Application> {
    const now = new Date();
    const application: Application = {
      jobUrl: null,
      location: null,
      workMode: null,
      salaryRange: null,
      notes: null,
      contactName: null,
      contactEmail: null,
      source: null,
      followUpAt: null,
      ...data,
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    this.applications.set(application.id, application);
    this.owners.set(application.id, ownerId);
    this.history.set(application.id, [statusChange(application.id, null, data.status, now)]);
    return Promise.resolve({ ...application });
  }

  findAll(ownerId: string): Promise<Application[]> {
    const mine = [...this.applications.values()].filter(
      (application) => this.owners.get(application.id) === ownerId,
    );
    const sorted = mine.sort(
      (a, b) =>
        b.appliedAt.localeCompare(a.appliedAt) || b.createdAt.getTime() - a.createdAt.getTime(),
    );
    return Promise.resolve(sorted.map((application) => ({ ...application })));
  }

  findById(ownerId: string, id: string): Promise<Application | null> {
    const application = this.owned(ownerId, id);
    return Promise.resolve(application ? { ...application } : null);
  }

  update(
    ownerId: string,
    id: string,
    changes: ApplicationChanges,
    expectedStatus?: ApplicationStatus,
  ): Promise<Application | null> {
    const current = this.owned(ownerId, id);
    if (!current || (expectedStatus && current.status !== expectedStatus)) {
      return Promise.resolve(null);
    }

    const updated: Application = { ...current, ...changes, updatedAt: new Date() };
    this.applications.set(id, updated);
    return Promise.resolve({ ...updated });
  }

  delete(ownerId: string, id: string): Promise<boolean> {
    if (!this.owned(ownerId, id)) return Promise.resolve(false);
    this.history.delete(id);
    this.owners.delete(id);
    return Promise.resolve(this.applications.delete(id));
  }

  changeStatus(
    ownerId: string,
    id: string,
    from: ApplicationStatus,
    to: ApplicationStatus,
    followUpAt: string | null = null,
  ): Promise<Application | null> {
    const current = this.owned(ownerId, id);
    if (!current || current.status !== from) return Promise.resolve(null);

    const now = new Date();
    const updated: Application = { ...current, status: to, followUpAt, updatedAt: now };
    this.applications.set(id, updated);
    this.history.get(id)?.push(statusChange(id, from, to, now));
    return Promise.resolve({ ...updated });
  }

  findStatusHistory(ownerId: string, id: string): Promise<StatusChange[] | null> {
    const changes = this.owned(ownerId, id) ? this.history.get(id) : undefined;
    return Promise.resolve(changes ? changes.map((change) => ({ ...change })) : null);
  }

  async findTimelines(ownerId: string): Promise<ApplicationTimeline[]> {
    return (await this.findAll(ownerId)).map(({ id, source, appliedAt }) => ({
      source,
      appliedAt,
      changes: this.history.get(id)!.map(({ to, changedAt }) => ({ to, changedAt })),
    }));
  }
}

function statusChange(
  applicationId: string,
  from: ApplicationStatus | null,
  to: ApplicationStatus,
  changedAt: Date,
): StatusChange {
  return { id: randomUUID(), applicationId, from, to, changedAt };
}
