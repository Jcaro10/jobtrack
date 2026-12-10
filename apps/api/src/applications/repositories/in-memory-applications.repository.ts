import { randomUUID } from 'node:crypto';
import type { Application, ApplicationChanges, NewApplication } from '../application.js';
import { ApplicationsRepository } from './applications.repository.js';

/** Repository kept in memory; used by unit tests so they need no database. */
export class InMemoryApplicationsRepository extends ApplicationsRepository {
  private readonly applications = new Map<string, Application>();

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
    return Promise.resolve(this.applications.delete(id));
  }
}
