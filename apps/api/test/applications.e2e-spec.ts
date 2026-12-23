import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

const MISSING_ID = '00000000-0000-4000-8000-000000000000';

const minimal = {
  company: 'Acme',
  position: 'Junior Backend Developer',
  status: 'APPLIED',
  appliedAt: '2026-12-01',
};

/** `allowedNext` the API returns for each status used below. */
const FROM_APPLIED = [
  'SCREENING',
  'TECHNICAL_INTERVIEW',
  'FINAL_INTERVIEW',
  'OFFER',
  'REJECTED',
  'WITHDRAWN',
];
const FROM_TECHNICAL_INTERVIEW = ['FINAL_INTERVIEW', 'OFFER', 'REJECTED', 'WITHDRAWN'];
const FROM_OFFER = ['ACCEPTED', 'REJECTED', 'WITHDRAWN'];

const complete = {
  ...minimal,
  jobUrl: 'https://jobs.acme.com/123',
  location: 'Bogotá',
  workMode: 'HYBRID',
  salaryRange: 'USD 1500-2000',
  notes: 'Referred by a friend',
  contactName: 'Ana Pérez',
  contactEmail: 'ana@acme.com',
  source: 'REFERRAL',
};

describe('Applications (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  /** Logged in as the user registered before each test; keeps its cookies. */
  let agent: ReturnType<typeof request.agent>;

  const http = () => agent;
  const anonymous = () => request(app.getHttpServer());
  /** A second, independent session for another user. */
  const otherUser = async () => {
    const other = request.agent(app.getHttpServer());
    await other
      .post('/auth/register')
      .send({ email: 'other@example.com', password: 'another password' })
      .expect(201);
    return other;
  };
  const count = () => prisma.application.count();

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await prisma.user.deleteMany(); // cascades to applications and refresh tokens
    agent = request.agent(app.getHttpServer());
    await agent
      .post('/auth/register')
      .send({ email: 'ana@example.com', password: 'correct horse battery' })
      .expect(201);
  });

  describe('authentication', () => {
    it.each([
      ['post', '/applications'],
      ['get', '/applications'],
      ['get', `/applications/${MISSING_ID}`],
      ['patch', `/applications/${MISSING_ID}`],
      ['patch', `/applications/${MISSING_ID}/status`],
      ['get', `/applications/${MISSING_ID}/status-history`],
      ['delete', `/applications/${MISSING_ID}`],
    ] as const)('rejects %s %s without a session with 401', async (method, path) => {
      const response = await anonymous()[method](path).send(minimal).expect(401);

      expect(response.body.message).toBe('Authentication required');
      expect(await count()).toBe(0);
    });

    it('rejects creating with a valid token of a deleted user with 401 and stores nothing', async () => {
      await prisma.user.deleteMany(); // the session cookies stay valid, but the owner is gone

      const response = await http().post('/applications').send(minimal).expect(401);

      expect(response.body.message).toBe('Authentication required');
      expect(await count()).toBe(0);
      expect(await prisma.statusChange.count()).toBe(0);
    });
  });

  describe("another user's application", () => {
    it('is invisible: every route answers 404 and nothing changes', async () => {
      const created = await http().post('/applications').send(complete).expect(201);
      const id = created.body.id as string;
      const other = await otherUser();
      const notFound = `Application ${id} not found`;

      expect((await other.get('/applications').expect(200)).body).toEqual([]);
      for (const call of [
        other.get(`/applications/${id}`),
        other.patch(`/applications/${id}`).send({ notes: 'hijacked' }),
        other.patch(`/applications/${id}/status`).send({ status: 'OFFER' }),
        other.get(`/applications/${id}/status-history`),
        other.delete(`/applications/${id}`),
      ]) {
        expect((await call.expect(404)).body.message).toBe(notFound);
      }

      expect((await http().get(`/applications/${id}`).expect(200)).body).toEqual(created.body);
      expect((await http().get(`/applications/${id}/status-history`)).body).toHaveLength(1);
    });

    it('is not listed next to my own', async () => {
      await http().post('/applications').send(minimal).expect(201);
      const other = await otherUser();
      const theirs = await other.post('/applications').send(complete).expect(201);

      const response = await http().get('/applications').expect(200);

      expect(response.body).toHaveLength(1);
      expect(response.body[0].id).not.toBe(theirs.body.id);
      expect(response.body[0]).not.toHaveProperty('userId');
    });
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /applications', () => {
    it('creates an application with every field and returns 201', async () => {
      const response = await http().post('/applications').send(complete).expect(201);

      expect(response.body).toMatchObject({ ...complete, allowedNext: FROM_APPLIED });
      expect(response.body.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(typeof response.body.createdAt).toBe('string');
      expect(typeof response.body.updatedAt).toBe('string');
      expect(await count()).toBe(1);
    });

    it('creates an application with only the required fields; the rest are null', async () => {
      const response = await http().post('/applications').send(minimal).expect(201);

      expect(response.body).toMatchObject({
        ...minimal,
        jobUrl: null,
        location: null,
        workMode: null,
        salaryRange: null,
        notes: null,
        contactName: null,
        contactEmail: null,
        source: null,
        allowedNext: FROM_APPLIED,
      });
    });

    it.each([
      ['OFFER', FROM_OFFER],
      ['REJECTED', []],
    ])('returns allowedNext for a new %s application', async (status, allowedNext) => {
      const response = await http()
        .post('/applications')
        .send({ ...minimal, status })
        .expect(201);

      expect(response.body.allowedNext).toEqual(allowedNext);
    });

    it.each([
      ['company is missing', { ...minimal, company: undefined }, 'company'],
      ['company is empty', { ...minimal, company: '' }, 'company'],
      ['position is missing', { ...minimal, position: undefined }, 'position'],
      ['status is missing', { ...minimal, status: undefined }, 'status'],
      ['status is unknown', { ...minimal, status: 'HIRED' }, 'status'],
      ['appliedAt is missing', { ...minimal, appliedAt: undefined }, 'appliedAt'],
      ['appliedAt is not a real date', { ...minimal, appliedAt: '2026-02-30' }, 'appliedAt'],
      ['appliedAt has a time', { ...minimal, appliedAt: '2026-12-01T10:00:00Z' }, 'appliedAt'],
      ['appliedAt is in year 0000', { ...minimal, appliedAt: '0000-01-01' }, 'appliedAt'],
      ['jobUrl is not a URL', { ...minimal, jobUrl: 'not a url' }, 'jobUrl'],
      ['jobUrl is not http(s)', { ...minimal, jobUrl: 'ftp://jobs.acme.com/1' }, 'jobUrl'],
      ['workMode is unknown', { ...minimal, workMode: 'MARS' }, 'workMode'],
      ['contactEmail is not an email', { ...minimal, contactEmail: 'ana@' }, 'contactEmail'],
      ['source is unknown', { ...minimal, source: 'NEWSPAPER' }, 'source'],
      ['an unknown property is sent', { ...minimal, salary: 2000 }, 'salary'],
    ])('returns 400 and stores nothing when %s', async (_case, body, field) => {
      const response = await http().post('/applications').send(body).expect(400);

      expect(response.body.error).toBe('Bad Request');
      expect(response.body.message.join(' ')).toContain(field);
      expect(await count()).toBe(0);
    });
  });

  describe('GET /applications', () => {
    it('returns an empty list when there are no applications', async () => {
      await http().get('/applications').expect(200).expect([]);
    });

    it('lists applications, most recently applied first', async () => {
      for (const [company, appliedAt] of [
        ['Old', '2026-11-01'],
        ['New', '2026-12-05'],
        ['Middle', '2026-11-20'],
      ]) {
        await http()
          .post('/applications')
          .send({ ...minimal, company, appliedAt })
          .expect(201);
      }

      const response = await http().get('/applications').expect(200);

      expect(response.body.map((a: { company: string }) => a.company)).toEqual([
        'New',
        'Middle',
        'Old',
      ]);
    });

    it('returns allowedNext for every application', async () => {
      for (const [company, status, appliedAt] of [
        ['Applied', 'APPLIED', '2026-12-03'],
        ['Offer', 'OFFER', '2026-12-02'],
        ['Rejected', 'REJECTED', '2026-12-01'],
      ]) {
        await http()
          .post('/applications')
          .send({ ...minimal, company, status, appliedAt })
          .expect(201);
      }

      const response = await http().get('/applications').expect(200);

      expect(
        response.body.map((a: { company: string; allowedNext: string[] }) => [
          a.company,
          a.allowedNext,
        ]),
      ).toEqual([
        ['Applied', FROM_APPLIED],
        ['Offer', FROM_OFFER],
        ['Rejected', []],
      ]);
    });
  });

  describe('GET /applications/:id', () => {
    it('returns the application', async () => {
      const created = await http().post('/applications').send(complete).expect(201);

      const response = await http().get(`/applications/${created.body.id}`).expect(200);

      expect(response.body).toEqual(created.body);
      expect(response.body.allowedNext).toEqual(FROM_APPLIED);
    });

    it('returns an empty allowedNext for a final status', async () => {
      const created = await http()
        .post('/applications')
        .send({ ...minimal, status: 'REJECTED' })
        .expect(201);

      const response = await http().get(`/applications/${created.body.id}`).expect(200);

      expect(response.body.allowedNext).toEqual([]);
    });

    it('returns 404 for an unknown id', async () => {
      const response = await http().get(`/applications/${MISSING_ID}`).expect(404);

      expect(response.body.message).toBe(`Application ${MISSING_ID} not found`);
    });

    it('returns 400 when the id is not a UUID', async () => {
      await http().get('/applications/abc').expect(400);
    });
  });

  describe('PATCH /applications/:id', () => {
    it('updates only the given fields', async () => {
      const created = await http().post('/applications').send(complete).expect(201);

      const response = await http()
        .patch(`/applications/${created.body.id}`)
        .send({ position: 'Backend Developer', notes: null })
        .expect(200);

      expect(response.body).toEqual({
        ...created.body,
        position: 'Backend Developer',
        notes: null,
        updatedAt: response.body.updatedAt,
      });
      expect(response.body.allowedNext).toEqual(FROM_APPLIED);
      expect(new Date(response.body.updatedAt).getTime()).toBeGreaterThanOrEqual(
        new Date(created.body.updatedAt).getTime(),
      );
    });

    it('clears every optional field sent as null', async () => {
      const created = await http().post('/applications').send(complete).expect(201);
      const cleared = {
        jobUrl: null,
        location: null,
        workMode: null,
        salaryRange: null,
        notes: null,
        contactName: null,
        contactEmail: null,
        source: null,
      };

      const response = await http()
        .patch(`/applications/${created.body.id}`)
        .send(cleared)
        .expect(200);

      expect(response.body).toMatchObject({ ...minimal, ...cleared });
    });

    it.each([
      ['company is null', { company: null }],
      ['status is sent (it has its own endpoint)', { status: 'SCREENING' }],
      ['contactEmail is not an email', { contactEmail: 'ana@' }],
      ['an unknown property is sent', { salary: 2000 }],
    ])('returns 400 and leaves the application unchanged when %s', async (_case, body) => {
      const created = await http().post('/applications').send(complete).expect(201);

      await http().patch(`/applications/${created.body.id}`).send(body).expect(400);

      const stored = await http().get(`/applications/${created.body.id}`).expect(200);
      expect(stored.body).toEqual(created.body);
    });

    it('postpones the follow-up and clears it with null', async () => {
      const { body } = await http().post('/applications').send(minimal).expect(201);
      expect(body.followUpAt).toBe('2026-12-08');
      const patch = (followUpAt: unknown) =>
        http().patch(`/applications/${body.id}`).send({ followUpAt });

      expect((await patch('2027-01-05').expect(200)).body.followUpAt).toBe('2027-01-05');
      await patch('tomorrow').expect(400);
      await patch('2027-02-30').expect(400);
      expect((await patch(null).expect(200)).body.followUpAt).toBeNull();
    });

    it('does not accept a follow-up date on create', async () => {
      await http()
        .post('/applications')
        .send({ ...minimal, followUpAt: '2027-01-05' })
        .expect(400);
      expect(await count()).toBe(0);
    });

    it('rejects the status field with a validation message', async () => {
      const created = await http().post('/applications').send(complete).expect(201);

      const response = await http()
        .patch(`/applications/${created.body.id}`)
        .send({ status: 'SCREENING' })
        .expect(400);

      expect(response.body.message).toEqual(['property status should not exist']);
    });

    it('returns 404 for an unknown id and stores nothing', async () => {
      await http().patch(`/applications/${MISSING_ID}`).send({ notes: 'Call back' }).expect(404);

      expect(await count()).toBe(0);
    });
  });

  describe('PATCH /applications/:id/status', () => {
    const changeStatus = (id: string, status: unknown) =>
      http().patch(`/applications/${id}/status`).send({ status });

    it('moves the application to an allowed status and records the change', async () => {
      const created = await http().post('/applications').send(complete).expect(201);

      const response = await changeStatus(created.body.id, 'TECHNICAL_INTERVIEW').expect(200);

      const inFiveDays = new Date();
      inFiveDays.setUTCDate(inFiveDays.getUTCDate() + 5);
      expect(response.body).toEqual({
        ...created.body,
        status: 'TECHNICAL_INTERVIEW',
        allowedNext: FROM_TECHNICAL_INTERVIEW,
        followUpAt: inFiveDays.toISOString().slice(0, 10),
        updatedAt: response.body.updatedAt,
      });
      const stored = await http().get(`/applications/${created.body.id}`).expect(200);
      expect(stored.body).toEqual(response.body);
      const history = await http()
        .get(`/applications/${created.body.id}/status-history`)
        .expect(200);
      expect(
        history.body.map(({ from, to }: { from: string; to: string }) => ({ from, to })),
      ).toEqual([
        { from: null, to: complete.status },
        { from: complete.status, to: 'TECHNICAL_INTERVIEW' },
      ]);
    });

    it('walks the whole pipeline to a final status', async () => {
      const created = await http()
        .post('/applications')
        .send({ ...minimal, status: 'WISHLIST' })
        .expect(201);

      expect(created.body.allowedNext).toEqual(['APPLIED', 'WITHDRAWN']);
      for (const [status, allowedNext] of [
        ['APPLIED', FROM_APPLIED],
        ['SCREENING', ['TECHNICAL_INTERVIEW', 'FINAL_INTERVIEW', 'OFFER', 'REJECTED', 'WITHDRAWN']],
        ['FINAL_INTERVIEW', ['OFFER', 'REJECTED', 'WITHDRAWN']],
        ['OFFER', FROM_OFFER],
        ['ACCEPTED', []],
      ] as const) {
        const response = await changeStatus(created.body.id, status).expect(200);
        expect(response.body.allowedNext).toEqual(allowedNext);
      }

      await changeStatus(created.body.id, 'WITHDRAWN').expect(409);
      const history = await http()
        .get(`/applications/${created.body.id}/status-history`)
        .expect(200);
      expect(history.body.map(({ to }: { to: string }) => to)).toEqual([
        'WISHLIST',
        'APPLIED',
        'SCREENING',
        'FINAL_INTERVIEW',
        'OFFER',
        'ACCEPTED',
      ]);
    });

    it.each([
      [
        'OFFER',
        'WISHLIST',
        'Cannot change status from OFFER to WISHLIST. Allowed: ACCEPTED, REJECTED, WITHDRAWN',
      ],
      [
        'REJECTED',
        'OFFER',
        'Cannot change status from REJECTED to OFFER. REJECTED is a final status',
      ],
      [
        'APPLIED',
        'APPLIED',
        'Cannot change status from APPLIED to APPLIED. Allowed: SCREENING, TECHNICAL_INTERVIEW, FINAL_INTERVIEW, OFFER, REJECTED, WITHDRAWN',
      ],
    ])('returns 409 for %s → %s and changes nothing', async (from, to, message) => {
      const created = await http()
        .post('/applications')
        .send({ ...minimal, status: from })
        .expect(201);

      const response = await changeStatus(created.body.id, to).expect(409);

      expect(response.body).toEqual({ statusCode: 409, error: 'Conflict', message });
      const stored = await http().get(`/applications/${created.body.id}`).expect(200);
      expect(stored.body).toEqual(created.body);
      const history = await http()
        .get(`/applications/${created.body.id}/status-history`)
        .expect(200);
      expect(history.body).toHaveLength(1);
    });

    it.each([
      ['status is unknown', { status: 'HIRED' }],
      ['status is missing', {}],
      ['another property is sent', { status: 'SCREENING', notes: 'x' }],
    ])('returns 400 and changes nothing when %s', async (_case, body) => {
      const created = await http().post('/applications').send(complete).expect(201);

      await http().patch(`/applications/${created.body.id}/status`).send(body).expect(400);

      const stored = await http().get(`/applications/${created.body.id}`).expect(200);
      expect(stored.body).toEqual(created.body);
    });

    it('returns 404 for an unknown id and stores nothing', async () => {
      const response = await changeStatus(MISSING_ID, 'OFFER').expect(404);

      expect(response.body.message).toBe(`Application ${MISSING_ID} not found`);
      expect(await count()).toBe(0);
    });

    it('returns 400 when the id is not a UUID', async () => {
      await changeStatus('not-a-uuid', 'OFFER').expect(400);
    });

    it('lets only one of two concurrent changes from the same status win', async () => {
      const created = await http().post('/applications').send(complete).expect(201);

      const responses = await Promise.all([
        changeStatus(created.body.id, 'REJECTED'),
        changeStatus(created.body.id, 'WITHDRAWN'),
      ]);

      expect(responses.map((response) => response.status).sort((a, b) => a - b)).toEqual([
        200, 409,
      ]);
      const history = await http()
        .get(`/applications/${created.body.id}/status-history`)
        .expect(200);
      expect(history.body).toHaveLength(2);
    });
  });

  describe('GET /applications/:id/status-history', () => {
    it('returns the initial status of a new application', async () => {
      const created = await http().post('/applications').send(complete).expect(201);

      const response = await http()
        .get(`/applications/${created.body.id}/status-history`)
        .expect(200);

      expect(response.body).toEqual([
        {
          id: expect.any(String),
          applicationId: created.body.id,
          from: null,
          to: complete.status,
          changedAt: expect.any(String),
        },
      ]);
    });

    it('returns 404 for an unknown id', async () => {
      const response = await http().get(`/applications/${MISSING_ID}/status-history`).expect(404);

      expect(response.body.message).toBe(`Application ${MISSING_ID} not found`);
    });

    it('returns 404 after the application is deleted', async () => {
      const created = await http().post('/applications').send(complete).expect(201);
      await http().delete(`/applications/${created.body.id}`).expect(204);

      await http().get(`/applications/${created.body.id}/status-history`).expect(404);
    });
  });

  describe('DELETE /applications/:id', () => {
    it('deletes the application and returns 204', async () => {
      const created = await http().post('/applications').send(minimal).expect(201);

      await http().delete(`/applications/${created.body.id}`).expect(204);

      await http().get(`/applications/${created.body.id}`).expect(404);
      expect(await count()).toBe(0);
    });

    it('returns 404 for an unknown id and keeps the other applications', async () => {
      await http().post('/applications').send(minimal).expect(201);

      await http().delete(`/applications/${MISSING_ID}`).expect(404);

      expect(await count()).toBe(1);
    });
  });
});
