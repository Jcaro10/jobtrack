import { Test } from '@nestjs/testing';
import { AppModule } from './../src/app.module.js';
import type { ApplicationStatus, NewApplication } from './../src/applications/application.js';
import {
  ApplicationsRepository,
  OwnerNotFoundError,
} from './../src/applications/repositories/applications.repository.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

/**
 * Integration tests of the Prisma repository against a real PostgreSQL. They
 * pin guarantees that HTTP tests cannot force, such as two status changes
 * racing inside the database.
 */
describe('PrismaApplicationsRepository (integration)', () => {
  let prisma: PrismaService;
  let repository: ApplicationsRepository;
  let close: () => Promise<void>;
  let owner: string;
  let otherUser: string;

  const applied: NewApplication = {
    company: 'Acme',
    position: 'Junior Backend Developer',
    status: 'APPLIED',
    appliedAt: '2026-12-01',
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    repository = app.get(ApplicationsRepository);
    close = () => app.close();
  });

  beforeEach(async () => {
    await prisma.user.deleteMany(); // cascades to applications, history and refresh tokens
    const user = (email: string) =>
      prisma.user.create({ data: { email, passwordHash: 'not-a-real-hash' } });
    owner = (await user('owner@example.com')).id;
    otherUser = (await user('other@example.com')).id;
  });

  describe('ownership', () => {
    it("never reads or changes another user's application", async () => {
      const created = await repository.create(owner, applied);

      expect(await repository.findAll(otherUser)).toEqual([]);
      expect(await repository.findById(otherUser, created.id)).toBeNull();
      expect(await repository.update(otherUser, created.id, { notes: 'x' })).toBeNull();
      expect(await repository.changeStatus(otherUser, created.id, 'APPLIED', 'OFFER')).toBeNull();
      expect(await repository.findStatusHistory(otherUser, created.id)).toBeNull();
      expect(await repository.delete(otherUser, created.id)).toBe(false);

      expect(await repository.findById(owner, created.id)).toEqual(created);
      expect(await repository.findStatusHistory(owner, created.id)).toHaveLength(1);
    });

    it('does not expose the owner id on the domain object', async () => {
      const created = await repository.create(owner, applied);

      expect(created).not.toHaveProperty('userId');
    });

    it("deletes a user's applications when the user is deleted", async () => {
      await repository.create(owner, applied);

      await prisma.user.delete({ where: { id: owner } });

      expect(await prisma.application.count()).toBe(0);
    });

    it('creates nothing and throws OwnerNotFoundError when the owner does not exist', async () => {
      await prisma.user.delete({ where: { id: owner } });

      await expect(repository.create(owner, applied)).rejects.toBeInstanceOf(OwnerNotFoundError);

      expect(await prisma.application.count()).toBe(0);
      expect(await prisma.statusChange.count()).toBe(0);
    });
  });

  afterAll(async () => {
    await close();
  });

  describe('follow-up date', () => {
    it('is stored on create, replaced by a status change and read back as a day', async () => {
      const created = await repository.create(owner, { ...applied, followUpAt: '2026-12-08' });
      expect(created.followUpAt).toBe('2026-12-08');

      const moved = await repository.changeStatus(
        owner,
        created.id,
        'APPLIED',
        'OFFER',
        '2026-12-25',
      );
      expect(moved?.followUpAt).toBe('2026-12-25');
      expect((await repository.findById(owner, created.id))?.followUpAt).toBe('2026-12-25');
    });

    it('is not updated when the stored status is no longer the expected one', async () => {
      const created = await repository.create(owner, applied);
      await repository.changeStatus(owner, created.id, 'APPLIED', 'REJECTED');

      const stale = await repository.update(
        owner,
        created.id,
        { followUpAt: '2026-12-27' },
        'APPLIED',
      );

      expect(stale).toBeNull();
      expect((await repository.findById(owner, created.id))?.followUpAt).toBeNull();
    });
  });

  describe('changeStatus', () => {
    it('changes nothing when the stored status is no longer the expected one', async () => {
      const created = await repository.create(owner, applied);
      await repository.changeStatus(owner, created.id, 'APPLIED', 'SCREENING');

      const stale = await repository.changeStatus(owner, created.id, 'APPLIED', 'OFFER');

      expect(stale).toBeNull();
      expect(await repository.findById(owner, created.id)).toMatchObject({ status: 'SCREENING' });
      expect(await repository.findStatusHistory(owner, created.id)).toHaveLength(2);
    });

    it('lets exactly one of several concurrent changes from the same status win', async () => {
      const created = await repository.create(owner, applied);
      const targets: ApplicationStatus[] = [
        'SCREENING',
        'TECHNICAL_INTERVIEW',
        'FINAL_INTERVIEW',
        'OFFER',
        'REJECTED',
        'WITHDRAWN',
      ];

      const results = await Promise.all(
        targets.map((target) => repository.changeStatus(owner, created.id, 'APPLIED', target)),
      );

      const winners = results.filter((result) => result !== null);
      expect(winners).toHaveLength(1);
      const stored = await repository.findById(owner, created.id);
      expect(stored?.status).toBe(winners[0]?.status);
      const history = await repository.findStatusHistory(owner, created.id);
      expect(history?.map(({ from, to }) => ({ from, to }))).toEqual([
        { from: null, to: 'APPLIED' },
        { from: 'APPLIED', to: winners[0]?.status },
      ]);
    });
  });

  describe('findStatusHistory', () => {
    it('keeps the order of the changes even when they share the same timestamp', async () => {
      const created = await repository.create(owner, { ...applied, status: 'WISHLIST' });
      const steps: [ApplicationStatus, ApplicationStatus][] = [
        ['WISHLIST', 'APPLIED'],
        ['APPLIED', 'SCREENING'],
        ['SCREENING', 'OFFER'],
      ];
      for (const [from, to] of steps) {
        await repository.changeStatus(owner, created.id, from, to);
      }
      // Give every change the same timestamp, rewriting the newest first so the
      // physical row order in PostgreSQL ends up reversed.
      const rows = await prisma.statusChange.findMany({ where: { applicationId: created.id } });
      const sameInstant = new Date('2026-12-17T12:00:00.000Z');
      for (const row of [...rows].reverse()) {
        await prisma.statusChange.update({
          where: { id: row.id },
          data: { changedAt: sameInstant },
        });
      }

      const history = await repository.findStatusHistory(owner, created.id);

      expect(history?.map(({ to }) => to)).toEqual(['WISHLIST', 'APPLIED', 'SCREENING', 'OFFER']);
    });
  });
});
