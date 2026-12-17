import { Test } from '@nestjs/testing';
import { AppModule } from './../src/app.module.js';
import type { ApplicationStatus, NewApplication } from './../src/applications/application.js';
import { ApplicationsRepository } from './../src/applications/repositories/applications.repository.js';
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
    await prisma.application.deleteMany();
  });

  afterAll(async () => {
    await close();
  });

  describe('changeStatus', () => {
    it('changes nothing when the stored status is no longer the expected one', async () => {
      const created = await repository.create(applied);
      await repository.changeStatus(created.id, 'APPLIED', 'SCREENING');

      const stale = await repository.changeStatus(created.id, 'APPLIED', 'OFFER');

      expect(stale).toBeNull();
      expect(await repository.findById(created.id)).toMatchObject({ status: 'SCREENING' });
      expect(await repository.findStatusHistory(created.id)).toHaveLength(2);
    });

    it('lets exactly one of several concurrent changes from the same status win', async () => {
      const created = await repository.create(applied);
      const targets: ApplicationStatus[] = [
        'SCREENING',
        'TECHNICAL_INTERVIEW',
        'FINAL_INTERVIEW',
        'OFFER',
        'REJECTED',
        'WITHDRAWN',
      ];

      const results = await Promise.all(
        targets.map((target) => repository.changeStatus(created.id, 'APPLIED', target)),
      );

      const winners = results.filter((result) => result !== null);
      expect(winners).toHaveLength(1);
      const stored = await repository.findById(created.id);
      expect(stored?.status).toBe(winners[0]?.status);
      const history = await repository.findStatusHistory(created.id);
      expect(history?.map(({ from, to }) => ({ from, to }))).toEqual([
        { from: null, to: 'APPLIED' },
        { from: 'APPLIED', to: winners[0]?.status },
      ]);
    });
  });

  describe('findStatusHistory', () => {
    it('keeps the order of the changes even when they share the same timestamp', async () => {
      const created = await repository.create({ ...applied, status: 'WISHLIST' });
      const steps: [ApplicationStatus, ApplicationStatus][] = [
        ['WISHLIST', 'APPLIED'],
        ['APPLIED', 'SCREENING'],
        ['SCREENING', 'OFFER'],
      ];
      for (const [from, to] of steps) {
        await repository.changeStatus(created.id, from, to);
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

      const history = await repository.findStatusHistory(created.id);

      expect(history?.map(({ to }) => to)).toEqual(['WISHLIST', 'APPLIED', 'SCREENING', 'OFFER']);
    });
  });
});
