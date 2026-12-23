import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

describe('Insights (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await app.close();
  });

  const signUp = async (email: string) => {
    const agent = request.agent(app.getHttpServer());
    await agent
      .post('/auth/register')
      .send({ email, password: 'correct horse battery' })
      .expect(201);
    return agent;
  };

  it('requires a session', async () => {
    await request(app.getHttpServer()).get('/insights').expect(401);
  });

  it("summarizes the user's own applications from the stored history", async () => {
    const ana = await signUp('ana@example.com');
    const other = await signUp('other@example.com');
    const application = {
      company: 'Acme',
      position: 'Backend Developer',
      status: 'APPLIED',
      appliedAt: '2026-12-01',
    };
    await other
      .post('/applications')
      .send({ ...application, status: 'OFFER' })
      .expect(201);
    await ana.post('/applications').send(application).expect(201);
    const { body } = await ana
      .post('/applications')
      .send({ ...application, source: 'REFERRAL' })
      .expect(201);
    for (const status of ['SCREENING', 'REJECTED']) {
      await ana.patch(`/applications/${body.id}/status`).send({ status }).expect(200);
    }

    const response = await ana.get('/insights').expect(200);

    const day = 86_400_000;
    const sinceApplied = Math.floor(Date.now() / day) - Date.parse('2026-12-01') / day;
    expect(response.body).toEqual({
      sent: 2,
      replied: 1,
      interviewed: 1,
      offered: 0,
      stages: [
        { status: 'APPLIED', finished: 1, medianDays: sinceApplied },
        { status: 'SCREENING', finished: 1, medianDays: 0 },
        { status: 'TECHNICAL_INTERVIEW', finished: 0, medianDays: null },
        { status: 'FINAL_INTERVIEW', finished: 0, medianDays: null },
        { status: 'OFFER', finished: 0, medianDays: null },
      ],
      sources: expect.arrayContaining([
        { source: null, sent: 1, replied: 0 },
        { source: 'REFERRAL', sent: 1, replied: 1 },
      ]),
    });
    expect(response.body.sources).toHaveLength(2);
  });
});
