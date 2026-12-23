import { createHash } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request, { type Response } from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

/**
 * Security regression tests: forged access tokens, refresh token storage and races, cookie flags
 * in production, and rejected calls that must leave the database untouched.
 */

const credentials = { email: 'ana@example.com', password: 'correct horse battery' };
const application = {
  company: 'Acme',
  position: 'Junior Backend Developer',
  status: 'APPLIED',
  appliedAt: '2026-12-01',
};

interface SetCookie {
  value: string;
  attributes: string[];
}

/** Parses the Set-Cookie headers of a response into name → value + lowercased attributes. */
function setCookies(response: Response): Record<string, SetCookie> {
  const header = response.headers['set-cookie'] as unknown as string[] | undefined;
  const cookies: Record<string, SetCookie> = {};
  for (const line of header ?? []) {
    const [pair, ...attributes] = line.split(';').map((part) => part.trim());
    const separator = pair.indexOf('=');
    cookies[pair.slice(0, separator)] = {
      value: decodeURIComponent(pair.slice(separator + 1)),
      attributes: attributes.map((attribute) => attribute.toLowerCase()),
    };
  }
  return cookies;
}

const refreshCookie = (response: Response) =>
  `refresh_token=${setCookies(response).refresh_token.value}`;
const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const inOneHour = () => Math.floor(Date.now() / 1000) + 3600;

describe('Auth security (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const http = () => request(app.getHttpServer());
  const register = (body: object = credentials) => http().post('/auth/register').send(body);
  const refresh = (cookie: string) => http().post('/auth/refresh').set('Cookie', cookie);
  /** Signs with the server's own secret, so only the claims or options make the token invalid. */
  const sign = (payload: object, options: object = {}) =>
    app.get(JwtService).sign(payload, options);

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await prisma.user.deleteMany(); // cascades to applications, history and refresh tokens
  });

  afterAll(async () => {
    await app.close();
  });

  describe('forged access tokens', () => {
    it('rejects an unsigned token (alg "none") with 401 and sets no cookie', async () => {
      const registered = await register().expect(201);
      const header = base64url({ alg: 'none', typ: 'JWT' });
      const unsigned = `${header}.${base64url({ sub: registered.body.id, exp: inOneHour() })}.`;

      const response = await http()
        .get('/applications')
        .set('Cookie', `access_token=${unsigned}`)
        .expect(401);

      expect(response.body.message).toBe('Authentication required');
      expect(response.headers['set-cookie']).toBeUndefined();
    });

    it('rejects a token signed with the real secret but HS512 instead of HS256 with 401', async () => {
      const registered = await register().expect(201);
      const hs512 = sign({ sub: registered.body.id }, { algorithm: 'HS512' });

      const response = await http()
        .get('/auth/me')
        .set('Cookie', `access_token=${hs512}`)
        .expect(401);

      expect(response.body.message).toBe('Authentication required');
    });

    it.each([
      ['a numeric subject', { sub: 123 }],
      ['no subject', { role: 'admin' }],
    ])('rejects a validly signed token with %s with 401', async (_case, payload) => {
      await register().expect(201);
      const token = sign(payload);

      const response = await http()
        .get('/applications')
        .set('Cookie', `access_token=${token}`)
        .expect(401);

      expect(response.body.message).toBe('Authentication required');
    });
  });

  describe('refresh tokens', () => {
    it('stores only the SHA-256 hash of the refresh cookie, never its raw value', async () => {
      const registered = await register().expect(201);
      const raw = setCookies(registered).refresh_token.value;

      const stored = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(raw) } });

      expect(stored).toMatchObject({ userId: registered.body.id, revokedAt: null });
      expect(await prisma.refreshToken.count({ where: { tokenHash: raw } })).toBe(0);
      expect(await prisma.refreshToken.count()).toBe(1);
    });

    it('lets exactly one of 3 concurrent refreshes with the same cookie win; the others count as reuse and end the session by design (ADR 0006)', async () => {
      const registered = await register().expect(201);
      const cookie = refreshCookie(registered);

      const responses = await Promise.all([refresh(cookie), refresh(cookie), refresh(cookie)]);

      const statuses = responses.map((response) => response.status).sort((a, b) => a - b);
      expect(statuses).toEqual([200, 401, 401]);
      for (const rejected of responses.filter((response) => response.status === 401)) {
        expect(rejected.body.message).toBe('Invalid refresh token');
      }
      expect(await prisma.refreshToken.count({ where: { revokedAt: null } })).toBe(0);
      const winner = responses.find((response) => response.status === 200)!;
      const afterwards = await refresh(refreshCookie(winner)).expect(401);
      expect(afterwards.body.message).toBe('Invalid refresh token');
    });
  });

  describe('cookie flags', () => {
    const originalNodeEnv = process.env.NODE_ENV;

    afterEach(() => {
      process.env.NODE_ENV = originalNodeEnv;
    });

    it('marks both session cookies Secure in production', async () => {
      process.env.NODE_ENV = 'production';

      const response = await register().expect(201);

      const cookies = setCookies(response);
      expect(cookies.access_token.attributes).toContain('secure');
      expect(cookies.refresh_token.attributes).toContain('secure');
    });

    it('omits Secure outside production so local HTTP development works', async () => {
      process.env.NODE_ENV = 'test';

      const response = await register().expect(201);

      const cookies = setCookies(response);
      expect(cookies.access_token.attributes).not.toContain('secure');
      expect(cookies.refresh_token.attributes).not.toContain('secure');
    });
  });

  describe('rejected calls leave the database unchanged', () => {
    const snapshot = async () => ({
      applications: await prisma.application.findMany({ orderBy: { id: 'asc' } }),
      statusChanges: await prisma.statusChange.findMany({ orderBy: { sequence: 'asc' } }),
    });

    it("does not change or delete another user's application", async () => {
      const owner = request.agent(app.getHttpServer());
      await owner.post('/auth/register').send(credentials).expect(201);
      const created = await owner.post('/applications').send(application).expect(201);
      const id = created.body.id as string;
      await owner.patch(`/applications/${id}/status`).send({ status: 'SCREENING' }).expect(200);
      const intruder = request.agent(app.getHttpServer());
      await intruder
        .post('/auth/register')
        .send({ email: 'eve@example.com', password: 'another password' })
        .expect(201);
      const before = await snapshot();

      for (const call of [
        intruder.patch(`/applications/${id}/status`).send({ status: 'OFFER' }),
        intruder.patch(`/applications/${id}`).send({ notes: 'hijacked', company: 'Evil' }),
        intruder.delete(`/applications/${id}`),
      ]) {
        const response = await call.expect(404);
        expect(response.body.message).toBe(`Application ${id} not found`);
      }

      const after = await snapshot();
      expect(after).toEqual(before);
      expect(after.applications).toHaveLength(1);
      expect(after.statusChanges).toHaveLength(2);
    });

    it('a duplicate registration (409) leaves users and refresh tokens unchanged', async () => {
      await register().expect(201);
      const before = {
        users: await prisma.user.findMany({ orderBy: { id: 'asc' } }),
        refreshTokens: await prisma.refreshToken.findMany({ orderBy: { id: 'asc' } }),
      };

      const response = await register({ ...credentials, email: 'ANA@example.com' }).expect(409);

      expect(response.body.message).toBe('Email already registered');
      expect(setCookies(response)).toEqual({});
      expect({
        users: await prisma.user.findMany({ orderBy: { id: 'asc' } }),
        refreshTokens: await prisma.refreshToken.findMany({ orderBy: { id: 'asc' } }),
      }).toEqual(before);
    });
  });
});
