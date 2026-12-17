import { randomUUID } from 'node:crypto';
import type {
  Application,
  ApplicationChanges,
  ApplicationStatus,
  NewApplication,
  StatusChange,
} from '../application.js';
import { ApplicationsRepository } from './applications.repository.js';

/** Repository kept in memory; used by unit tests so they need no database. */
export class InMemoryApplicationsRepository extends ApplicationsRepository {
  private readonly applications = new Map<string, Application>();
  private readonly history = new Map<string, StatusChange[]>();

  create(data: NewApplication): Promise<Application> {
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
      ...data,
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    this.applications.set(application.id, application);
    this.history.set(application.id, [statusChange(application.id, null, data.status, now)]);
    return Promise.resolve({ ...application });
  }

  findAll(): Promise<Application[]> {
    const sorted = [...this.applications.values()].sort(
      (a, b) =>
        b.appliedAt.localeCompare(a.appliedAt) || b.createdAt.getTime() - a.createdAt.getTime(),
    );
    return Promise.resolve(sorted.map((application) => ({ ...application })));
  }

  findById(id: string): Promise<Application | null> {
    const application = this.applications.get(id);
    return Promise.resolve(application ? { ...application } : null);
  }

  update(id: string, changes: ApplicationChanges): Promise<Application | null> {
    const current = this.applications.get(id);
    if (!current) return Promise.resolve(null);

    const updated: Application = { ...current, ...changes, updatedAt: new Date() };
    this.applications.set(id, updated);
    return Promise.resolve({ ...updated });
  }

  delete(id: string): Promise<boolean> {
    this.history.delete(id);
    return Promise.resolve(this.applications.delete(id));
  }

  changeStatus(
    id: string,
    from: ApplicationStatus,
    to: ApplicationStatus,
  ): Promise<Application | null> {
    const current = this.applications.get(id);
    if (!current || current.status !== from) return Promise.resolve(null);

    const now = new Date();
    const updated: Application = { ...current, status: to, updatedAt: now };
    this.applications.set(id, updated);
    this.history.get(id)?.push(statusChange(id, from, to, now));
    return Promise.resolve({ ...updated });
  }

  findStatusHistory(id: string): Promise<StatusChange[] | null> {
    const changes = this.history.get(id);
    return Promise.resolve(changes ? changes.map((change) => ({ ...change })) : null);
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
