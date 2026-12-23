import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request, { type Response } from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

const credentials = { email: 'ana@example.com', password: 'correct horse battery' };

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

const accessCookie = (response: Response) =>
  `access_token=${setCookies(response).access_token.value}`;
const refreshCookie = (response: Response) =>
  `refresh_token=${setCookies(response).refresh_token.value}`;

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const http = () => request(app.getHttpServer());
  const register = (body: object = credentials) => http().post('/auth/register').send(body);
  const login = (body: object = credentials) => http().post('/auth/login').send(body);
  const refresh = (cookie?: string) => {
    const call = http().post('/auth/refresh');
    return cookie ? call.set('Cookie', cookie) : call;
  };

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await prisma.user.deleteMany(); // cascades to refresh tokens
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /auth/register', () => {
    it('creates the user, stores only a hash and starts a session in httpOnly cookies', async () => {
      const response = await register({ ...credentials, email: 'Ana@Example.com' }).expect(201);

      expect(response.body).toEqual({
        id: expect.any(String),
        email: 'ana@example.com',
        createdAt: expect.any(String),
      });
      const cookies = setCookies(response);
      expect(cookies.access_token.attributes).toEqual(
        expect.arrayContaining(['httponly', 'samesite=strict', 'path=/']),
      );
      expect(cookies.refresh_token.attributes).toEqual(
        expect.arrayContaining(['httponly', 'samesite=strict', 'path=/api/auth']),
      );
      const users = await prisma.user.findMany();
      expect(users).toHaveLength(1);
      expect(users[0].passwordHash).not.toContain(credentials.password);
      expect(users[0].passwordHash.startsWith('scrypt$')).toBe(true);
      expect(await prisma.refreshToken.count()).toBe(1);
      const stored = await prisma.refreshToken.findFirstOrThrow();
      expect(stored.tokenHash).not.toBe(cookies.refresh_token.value);
    });

    it('rejects an email that is already registered, ignoring case, with 409', async () => {
      await register().expect(201);

      const response = await register({ ...credentials, email: 'ANA@example.com' }).expect(409);

      expect(response.body.message).toBe('Email already registered');
      expect(setCookies(response)).toEqual({});
      expect(await prisma.user.count()).toBe(1);
    });

    it.each([
      ['an invalid email', { ...credentials, email: 'not-an-email' }],
      ['a password shorter than 8 characters', { ...credentials, password: 'short' }],
      ['a password longer than 128 characters', { ...credentials, password: 'x'.repeat(129) }],
      ['a missing password', { email: credentials.email }],
      ['an unknown property', { ...credentials, role: 'admin' }],
    ])('rejects %s with 400 and stores nothing', async (_case, body) => {
      const response = await register(body).expect(400);

      expect(setCookies(response)).toEqual({});
      expect(await prisma.user.count()).toBe(0);
    });
  });

  describe('POST /auth/login', () => {
    beforeEach(async () => {
      await register().expect(201);
    });

    it('returns the user and a new session', async () => {
      const response = await login({ ...credentials, email: 'ANA@example.com' }).expect(200);

      expect(response.body).toEqual({
        id: expect.any(String),
        email: 'ana@example.com',
        createdAt: expect.any(String),
      });
      expect(Object.keys(setCookies(response)).sort()).toEqual(['access_token', 'refresh_token']);
      expect(await prisma.refreshToken.count()).toBe(2);
    });

    it.each([
      ['a wrong password', { ...credentials, password: 'wrong password!' }],
      ['an unknown email', { ...credentials, email: 'nobody@example.com' }],
    ])('rejects %s with the same 401 message and no session', async (_case, body) => {
      const response = await login(body).expect(401);

      expect(response.body.message).toBe('Invalid email or password');
      expect(setCookies(response)).toEqual({});
      expect(await prisma.refreshToken.count()).toBe(1);
    });
  });

  describe('GET /auth/me', () => {
    it('returns the current user from the access cookie', async () => {
      const registered = await register().expect(201);

      const response = await http()
        .get('/auth/me')
        .set('Cookie', accessCookie(registered))
        .expect(200);

      expect(response.body).toEqual(registered.body);
    });

    it('rejects a request without an access cookie with 401', async () => {
      const response = await http().get('/auth/me').expect(401);

      expect(response.body.message).toBe('Authentication required');
    });

    it('rejects a tampered access token with 401', async () => {
      const registered = await register().expect(201);
      const token = setCookies(registered).access_token.value;
      const tampered = `${token.slice(0, -2)}${token.endsWith('AA') ? 'BB' : 'AA'}`;

      await http().get('/auth/me').set('Cookie', `access_token=${tampered}`).expect(401);
    });

    it('rejects an access token signed with another secret with 401', async () => {
      const registered = await register().expect(201);
      const forged = new JwtService({ secret: 'not-the-server-secret' }).sign({
        sub: registered.body.id,
      });

      await http().get('/auth/me').set('Cookie', `access_token=${forged}`).expect(401);
    });

    it('rejects an expired access token with 401', async () => {
      const registered = await register().expect(201);
      const expired = app.get(JwtService).sign({ sub: registered.body.id }, { expiresIn: -10 });

      await http().get('/auth/me').set('Cookie', `access_token=${expired}`).expect(401);
    });
  });

  describe('POST /auth/refresh', () => {
    it('rotates the refresh token and issues a new access token', async () => {
      const registered = await register().expect(201);

      const response = await refresh(refreshCookie(registered)).expect(200);

      expect(response.body).toEqual(registered.body);
      const cookies = setCookies(response);
      expect(cookies.refresh_token.value).not.toBe(setCookies(registered).refresh_token.value);
      expect(cookies.refresh_token.attributes).toEqual(
        expect.arrayContaining(['httponly', 'samesite=strict', 'path=/api/auth']),
      );
      await http().get('/auth/me').set('Cookie', accessCookie(response)).expect(200);
      const tokens = await prisma.refreshToken.findMany();
      expect(tokens).toHaveLength(2);
      expect(new Set(tokens.map((token) => token.familyId)).size).toBe(1);
      expect(tokens.filter((token) => token.revokedAt === null)).toHaveLength(1);
    });

    it('treats a reused refresh token as stolen and revokes its whole family', async () => {
      const registered = await register().expect(201);
      const rotated = await refresh(refreshCookie(registered)).expect(200);

      const reuse = await refresh(refreshCookie(registered)).expect(401);

      expect(reuse.body.message).toBe('Invalid refresh token');
      const newest = await refresh(refreshCookie(rotated)).expect(401);
      expect(newest.body.message).toBe('Invalid refresh token');
      expect(await prisma.refreshToken.count({ where: { revokedAt: null } })).toBe(0);
    });

    it('revokes only the family of the reused token, not other sessions', async () => {
      const registered = await register().expect(201);
      const otherSession = await login().expect(200);
      await refresh(refreshCookie(registered)).expect(200);

      await refresh(refreshCookie(registered)).expect(401);

      await refresh(refreshCookie(otherSession)).expect(200);
    });

    it('rejects a missing refresh cookie with 401', async () => {
      const response = await refresh().expect(401);

      expect(response.body.message).toBe('Invalid refresh token');
    });

    it('rejects an unknown refresh token with 401', async () => {
      await register().expect(201);

      await refresh('refresh_token=unknown-token').expect(401);

      expect(await prisma.refreshToken.count({ where: { revokedAt: null } })).toBe(1);
    });

    it('rejects an expired refresh token with 401', async () => {
      const registered = await register().expect(201);
      await prisma.refreshToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

      const response = await refresh(refreshCookie(registered)).expect(401);

      expect(response.body.message).toBe('Invalid refresh token');
    });

    it('clears both cookies when the refresh fails', async () => {
      const response = await refresh('refresh_token=unknown-token').expect(401);

      const cookies = setCookies(response);
      expect(cookies.access_token.value).toBe('');
      expect(cookies.refresh_token.value).toBe('');
      expect(cookies.refresh_token.attributes).toContain('path=/api/auth');
    });
  });

  describe('POST /auth/logout', () => {
    it('revokes the session and clears both cookies', async () => {
      const registered = await register().expect(201);

      const response = await http()
        .post('/auth/logout')
        .set('Cookie', refreshCookie(registered))
        .expect(204);

      const cookies = setCookies(response);
      expect(cookies.access_token.value).toBe('');
      expect(cookies.refresh_token.value).toBe('');
      expect(cookies.refresh_token.attributes).toContain('path=/api/auth');
      await refresh(refreshCookie(registered)).expect(401);
    });

    it('succeeds without a session', async () => {
      await http().post('/auth/logout').expect(204);
    });
  });
});
