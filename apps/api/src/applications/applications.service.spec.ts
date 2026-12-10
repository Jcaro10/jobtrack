import { NotFoundException } from '@nestjs/common';
import { ApplicationsService } from './applications.service.js';
import { InMemoryApplicationsRepository } from './repositories/in-memory-applications.repository.js';
import type { NewApplication } from './application.js';

const MISSING_ID = '00000000-0000-4000-8000-000000000000';

function newApplication(overrides: Partial<NewApplication> = {}): NewApplication {
  return {
    company: 'Acme',
    position: 'Junior Backend Developer',
    status: 'APPLIED',
    appliedAt: '2026-12-01',
    ...overrides,
  };
}

describe('ApplicationsService', () => {
  let repository: InMemoryApplicationsRepository;
  let service: ApplicationsService;

  beforeEach(() => {
    repository = new InMemoryApplicationsRepository();
    service = new ApplicationsService(repository);
  });

  it('creates an application with an id, timestamps and empty optional fields', async () => {
    const created = await service.create(newApplication());

    expect(created).toMatchObject({
      company: 'Acme',
      position: 'Junior Backend Developer',
      status: 'APPLIED',
      appliedAt: '2026-12-01',
      jobUrl: null,
      location: null,
      workMode: null,
      salaryRange: null,
      notes: null,
      contactName: null,
      contactEmail: null,
      source: null,
    });
    expect(created.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(created.createdAt).toBeInstanceOf(Date);
    expect(created.updatedAt).toBeInstanceOf(Date);
  });

  it('lists applications, most recently applied first', async () => {
    await service.create(newApplication({ company: 'Old', appliedAt: '2026-11-01' }));
    await service.create(newApplication({ company: 'New', appliedAt: '2026-12-05' }));
    await service.create(newApplication({ company: 'Middle', appliedAt: '2026-11-20' }));

    const companies = (await service.findAll()).map((application) => application.company);

    expect(companies).toEqual(['New', 'Middle', 'Old']);
  });

  it('finds an application by id', async () => {
    const created = await service.create(newApplication());

    await expect(service.findOne(created.id)).resolves.toEqual(created);
  });

  it('throws NotFoundException for an unknown id', async () => {
    await expect(service.findOne(MISSING_ID)).rejects.toThrow(
      new NotFoundException(`Application ${MISSING_ID} not found`),
    );
  });

  it('updates only the given fields and refreshes updatedAt', async () => {
    const created = await service.create(newApplication({ notes: 'Sent CV' }));

    const updated = await service.update(created.id, { status: 'SCREENING', location: 'Bogotá' });

    expect(updated).toMatchObject({
      id: created.id,
      company: 'Acme',
      status: 'SCREENING',
      location: 'Bogotá',
      notes: 'Sent CV',
      createdAt: created.createdAt,
    });
    expect(updated.updatedAt.getTime()).toBeGreaterThanOrEqual(created.updatedAt.getTime());
  });

  it('clears an optional field when it is updated to null', async () => {
    const created = await service.create(newApplication({ notes: 'Sent CV' }));

    const updated = await service.update(created.id, { notes: null });

    expect(updated.notes).toBeNull();
  });

  it('throws NotFoundException when updating an unknown id and stores nothing', async () => {
    await expect(service.update(MISSING_ID, { status: 'OFFER' })).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.findAll()).resolves.toEqual([]);
  });

  it('removes an application', async () => {
    const created = await service.create(newApplication());

    await service.remove(created.id);

    await expect(service.findOne(created.id)).rejects.toThrow(NotFoundException);
  });

  it('throws NotFoundException when removing an unknown id and keeps the others', async () => {
    const kept = await service.create(newApplication());

    await expect(service.remove(MISSING_ID)).rejects.toThrow(NotFoundException);
    await expect(service.findAll()).resolves.toEqual([kept]);
  });
});
