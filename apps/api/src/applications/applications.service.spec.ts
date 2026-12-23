import { ConflictException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ApplicationsService } from './applications.service.js';
import { OwnerNotFoundError } from './repositories/applications.repository.js';
import { InMemoryApplicationsRepository } from './repositories/in-memory-applications.repository.js';
import type { NewApplication } from './application.js';

const MISSING_ID = '00000000-0000-4000-8000-000000000000';
const OWNER = '11111111-1111-4111-8111-111111111111';
const OTHER_USER = '22222222-2222-4222-8222-222222222222';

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

  describe('ownership', () => {
    it("hides another user's applications as if they did not exist", async () => {
      const created = await service.create(OWNER, newApplication({ status: 'APPLIED' }));
      const notFound = `Application ${created.id} not found`;

      await expect(service.findAll(OTHER_USER)).resolves.toEqual([]);
      await expect(service.findOne(OTHER_USER, created.id)).rejects.toThrow(notFound);
      await expect(service.update(OTHER_USER, created.id, { notes: 'x' })).rejects.toThrow(
        notFound,
      );
      await expect(service.changeStatus(OTHER_USER, created.id, 'OFFER')).rejects.toThrow(notFound);
      await expect(service.statusHistory(OTHER_USER, created.id)).rejects.toThrow(notFound);
      await expect(service.remove(OTHER_USER, created.id)).rejects.toThrow(notFound);

      await expect(service.findOne(OWNER, created.id)).resolves.toEqual(created);
      await expect(service.statusHistory(OWNER, created.id)).resolves.toHaveLength(1);
    });

    it('lists only the applications of the given user', async () => {
      const mine = await service.create(OWNER, newApplication({ company: 'Mine' }));
      await service.create(OTHER_USER, newApplication({ company: 'Theirs' }));

      await expect(service.findAll(OWNER)).resolves.toEqual([mine]);
    });

    it('rejects creating for an owner the repository no longer knows with 401', async () => {
      // The access token is verified without a database query, so it can outlive its user.
      class OwnerlessRepository extends InMemoryApplicationsRepository {
        override create(ownerId: string): Promise<never> {
          return Promise.reject(new OwnerNotFoundError(ownerId));
        }
      }
      service = new ApplicationsService(new OwnerlessRepository());

      const creating = service.create(OWNER, newApplication());

      await expect(creating).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(creating).rejects.toThrow('Authentication required');
    });
  });

  it('creates an application with an id, timestamps and empty optional fields', async () => {
    const created = await service.create(OWNER, newApplication());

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
    await service.create(OWNER, newApplication({ company: 'Old', appliedAt: '2026-11-01' }));
    await service.create(OWNER, newApplication({ company: 'New', appliedAt: '2026-12-05' }));
    await service.create(OWNER, newApplication({ company: 'Middle', appliedAt: '2026-11-20' }));

    const companies = (await service.findAll(OWNER)).map((application) => application.company);

    expect(companies).toEqual(['New', 'Middle', 'Old']);
  });

  it('finds an application by id', async () => {
    const created = await service.create(OWNER, newApplication());

    await expect(service.findOne(OWNER, created.id)).resolves.toEqual(created);
  });

  it('throws NotFoundException for an unknown id', async () => {
    await expect(service.findOne(OWNER, MISSING_ID)).rejects.toThrow(
      new NotFoundException(`Application ${MISSING_ID} not found`),
    );
  });

  it('updates only the given fields and refreshes updatedAt', async () => {
    const created = await service.create(OWNER, newApplication({ notes: 'Sent CV' }));

    const updated = await service.update(OWNER, created.id, {
      position: 'Backend Dev',
      location: 'Bogotá',
    });

    expect(updated).toMatchObject({
      id: created.id,
      company: 'Acme',
      position: 'Backend Dev',
      status: 'APPLIED',
      location: 'Bogotá',
      notes: 'Sent CV',
      createdAt: created.createdAt,
    });
    expect(updated.updatedAt.getTime()).toBeGreaterThanOrEqual(created.updatedAt.getTime());
  });

  it('clears an optional field when it is updated to null', async () => {
    const created = await service.create(OWNER, newApplication({ notes: 'Sent CV' }));

    const updated = await service.update(OWNER, created.id, { notes: null });

    expect(updated.notes).toBeNull();
  });

  it('throws NotFoundException when updating an unknown id and stores nothing', async () => {
    await expect(service.update(OWNER, MISSING_ID, { notes: 'Call back' })).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.findAll(OWNER)).resolves.toEqual([]);
  });

  describe('follow-up date', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T15:00:00.000Z') });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it.each([
      ['WISHLIST', null],
      ['APPLIED', '2026-12-08'], // 7 days after applying
      ['SCREENING', '2026-12-25'], // 5 days from today
      ['TECHNICAL_INTERVIEW', '2026-12-25'],
      ['FINAL_INTERVIEW', '2026-12-25'],
      ['OFFER', '2026-12-25'],
      ['ACCEPTED', null],
      ['REJECTED', null],
      ['WITHDRAWN', null],
    ] as const)('of an application created as %s is %s', async (status, followUpAt) => {
      const created = await service.create(OWNER, newApplication({ status }));

      expect(created.followUpAt).toBe(followUpAt);
    });

    it('starts again from today on every status change and ends with the pipeline', async () => {
      const { id } = await service.create(OWNER, newApplication({ status: 'WISHLIST' }));

      expect((await service.changeStatus(OWNER, id, 'APPLIED')).followUpAt).toBe('2026-12-27');
      expect((await service.changeStatus(OWNER, id, 'OFFER')).followUpAt).toBe('2026-12-25');
      expect((await service.changeStatus(OWNER, id, 'ACCEPTED')).followUpAt).toBeNull();
    });

    it('follows a corrected application date while in APPLIED', async () => {
      const { id } = await service.create(OWNER, newApplication());

      const updated = await service.update(OWNER, id, { appliedAt: '2026-12-15' });

      expect(updated.followUpAt).toBe('2026-12-22');
    });

    it('ignores the application date in later stages', async () => {
      const { id } = await service.create(OWNER, newApplication({ status: 'SCREENING' }));

      const updated = await service.update(OWNER, id, { appliedAt: '2026-12-15' });

      expect(updated).toMatchObject({ appliedAt: '2026-12-15', followUpAt: '2026-12-25' });
    });

    it('can be postponed, and other edits keep it', async () => {
      const { id } = await service.create(OWNER, newApplication());

      await service.update(OWNER, id, { followUpAt: '2026-12-27' });
      const updated = await service.update(OWNER, id, { notes: 'x', appliedAt: '2026-12-01' });

      expect(updated.followUpAt).toBe('2026-12-27');
    });

    it.each(['WISHLIST', 'REJECTED'] as const)('cannot be set in %s', async (status) => {
      const { id } = await service.create(OWNER, newApplication({ status }));

      await expect(service.update(OWNER, id, { followUpAt: '2026-12-27' })).rejects.toThrow(
        new ConflictException(`An application in ${status} has no follow-up`),
      );
      expect((await service.findOne(OWNER, id)).followUpAt).toBeNull();
    });

    it('is not set when another request changed the status first', async () => {
      class RacedRepository extends InMemoryApplicationsRepository {
        override async update(...args: Parameters<InMemoryApplicationsRepository['update']>) {
          await super.changeStatus(args[0], args[1], 'APPLIED', 'REJECTED');
          return super.update(...args);
        }
      }
      service = new ApplicationsService(new RacedRepository());
      const { id } = await service.create(OWNER, newApplication());

      await expect(service.update(OWNER, id, { followUpAt: '2026-12-27' })).rejects.toThrow(
        ConflictException,
      );
      expect(await service.findOne(OWNER, id)).toMatchObject({
        status: 'REJECTED',
        followUpAt: null,
      });
    });
  });

  it('removes an application', async () => {
    const created = await service.create(OWNER, newApplication());

    await service.remove(OWNER, created.id);

    await expect(service.findOne(OWNER, created.id)).rejects.toThrow(NotFoundException);
  });

  it('throws NotFoundException when removing an unknown id and keeps the others', async () => {
    const kept = await service.create(OWNER, newApplication());

    await expect(service.remove(OWNER, MISSING_ID)).rejects.toThrow(NotFoundException);
    await expect(service.findAll(OWNER)).resolves.toEqual([kept]);
  });

  describe('status pipeline', () => {
    it('records the initial status in the history when an application is created', async () => {
      const created = await service.create(OWNER, newApplication({ status: 'WISHLIST' }));

      const history = await service.statusHistory(OWNER, created.id);

      expect(history).toEqual([
        {
          id: expect.any(String),
          applicationId: created.id,
          from: null,
          to: 'WISHLIST',
          changedAt: expect.any(Date),
        },
      ]);
    });

    it('changes to an allowed status, refreshes updatedAt and appends the change', async () => {
      const created = await service.create(OWNER, newApplication({ status: 'APPLIED' }));

      const changed = await service.changeStatus(OWNER, created.id, 'SCREENING');

      expect(changed).toMatchObject({ id: created.id, status: 'SCREENING', company: 'Acme' });
      expect(changed.updatedAt.getTime()).toBeGreaterThanOrEqual(created.updatedAt.getTime());
      await expect(service.findOne(OWNER, created.id)).resolves.toEqual(changed);
      const history = await service.statusHistory(OWNER, created.id);
      expect(history.map(({ from, to }) => ({ from, to }))).toEqual([
        { from: null, to: 'APPLIED' },
        { from: 'APPLIED', to: 'SCREENING' },
      ]);
    });

    it('rejects a transition the pipeline does not allow and changes nothing', async () => {
      const created = await service.create(OWNER, newApplication({ status: 'OFFER' }));

      await expect(service.changeStatus(OWNER, created.id, 'WISHLIST')).rejects.toThrow(
        new ConflictException(
          'Cannot change status from OFFER to WISHLIST. Allowed: ACCEPTED, REJECTED, WITHDRAWN',
        ),
      );
      await expect(service.findOne(OWNER, created.id)).resolves.toEqual(created);
      await expect(service.statusHistory(OWNER, created.id)).resolves.toHaveLength(1);
    });

    it('rejects any change from a final status', async () => {
      const created = await service.create(OWNER, newApplication({ status: 'REJECTED' }));

      await expect(service.changeStatus(OWNER, created.id, 'OFFER')).rejects.toThrow(
        new ConflictException(
          'Cannot change status from REJECTED to OFFER. REJECTED is a final status',
        ),
      );
      await expect(service.findOne(OWNER, created.id)).resolves.toEqual(created);
    });

    it('rejects a change when another request changed the status first', async () => {
      const created = await service.create(OWNER, newApplication({ status: 'APPLIED' }));
      // Simulate a request that read the application before a concurrent change.
      vi.spyOn(repository, 'findById').mockResolvedValueOnce({ ...created });
      await service.changeStatus(OWNER, created.id, 'REJECTED');
      vi.spyOn(repository, 'findById').mockResolvedValueOnce({ ...created });

      await expect(service.changeStatus(OWNER, created.id, 'SCREENING')).rejects.toThrow(
        new ConflictException(
          `Application ${created.id} status changed while processing the request; try again`,
        ),
      );
      await expect(service.findOne(OWNER, created.id)).resolves.toMatchObject({
        status: 'REJECTED',
      });
      await expect(service.statusHistory(OWNER, created.id)).resolves.toHaveLength(2);
    });

    it('throws NotFoundException when changing the status of an unknown id', async () => {
      await expect(service.changeStatus(OWNER, MISSING_ID, 'OFFER')).rejects.toThrow(
        new NotFoundException(`Application ${MISSING_ID} not found`),
      );
      await expect(service.findAll(OWNER)).resolves.toEqual([]);
    });

    it('throws NotFoundException for the history of an unknown id', async () => {
      await expect(service.statusHistory(OWNER, MISSING_ID)).rejects.toThrow(
        new NotFoundException(`Application ${MISSING_ID} not found`),
      );
    });

    describe('allowedNext', () => {
      it('lists the statuses a non-final application can move to, in pipeline order', async () => {
        const created = await service.create(OWNER, newApplication({ status: 'APPLIED' }));

        const expected = [
          'SCREENING',
          'TECHNICAL_INTERVIEW',
          'FINAL_INTERVIEW',
          'OFFER',
          'REJECTED',
          'WITHDRAWN',
        ];
        expect(created.allowedNext).toEqual(expected);
        expect((await service.findOne(OWNER, created.id)).allowedNext).toEqual(expected);
        expect((await service.findAll(OWNER)).map((a) => a.allowedNext)).toEqual([expected]);
        expect((await service.update(OWNER, created.id, { notes: 'x' })).allowedNext).toEqual(
          expected,
        );
      });

      it('is empty for a final status', async () => {
        const created = await service.create(OWNER, newApplication({ status: 'REJECTED' }));

        expect(created.allowedNext).toEqual([]);
        expect((await service.findOne(OWNER, created.id)).allowedNext).toEqual([]);
      });

      it('follows the new status after a status change', async () => {
        const created = await service.create(OWNER, newApplication({ status: 'APPLIED' }));

        const offer = await service.changeStatus(OWNER, created.id, 'OFFER');
        expect(offer.allowedNext).toEqual(['ACCEPTED', 'REJECTED', 'WITHDRAWN']);

        const accepted = await service.changeStatus(OWNER, created.id, 'ACCEPTED');
        expect(accepted.allowedNext).toEqual([]);
        expect((await service.findOne(OWNER, created.id)).allowedNext).toEqual([]);
      });

      it('is not added to the status history', async () => {
        const created = await service.create(OWNER, newApplication());

        const [entry] = await service.statusHistory(OWNER, created.id);

        expect(entry).not.toHaveProperty('allowedNext');
      });
    });

    it('removes the history together with its application', async () => {
      const created = await service.create(OWNER, newApplication());

      await service.remove(OWNER, created.id);

      await expect(service.statusHistory(OWNER, created.id)).rejects.toThrow(NotFoundException);
    });
  });
});
