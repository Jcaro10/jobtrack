import { vi } from 'vitest';
import type { Application, ApplicationStatus, StatusChange } from '../api/applications';
import type { Insights } from '../api/insights';

const ALLOWED_NEXT: Record<ApplicationStatus, ApplicationStatus[]> = {
  WISHLIST: ['APPLIED', 'WITHDRAWN'],
  APPLIED: [
    'SCREENING',
    'TECHNICAL_INTERVIEW',
    'FINAL_INTERVIEW',
    'OFFER',
    'REJECTED',
    'WITHDRAWN',
  ],
  SCREENING: ['TECHNICAL_INTERVIEW', 'FINAL_INTERVIEW', 'OFFER', 'REJECTED', 'WITHDRAWN'],
  TECHNICAL_INTERVIEW: ['FINAL_INTERVIEW', 'OFFER', 'REJECTED', 'WITHDRAWN'],
  FINAL_INTERVIEW: ['OFFER', 'REJECTED', 'WITHDRAWN'],
  OFFER: ['ACCEPTED', 'REJECTED', 'WITHDRAWN'],
  ACCEPTED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

/** What the API answers before anything is sent. */
export const NO_INSIGHTS: Insights = {
  sent: 0,
  replied: 0,
  interviewed: 0,
  offered: 0,
  stages: (
    ['APPLIED', 'SCREENING', 'TECHNICAL_INTERVIEW', 'FINAL_INTERVIEW', 'OFFER'] as const
  ).map((status) => ({ status, finished: 0, medianDays: null })),
  sources: [],
};

let nextId = 1;

/** Builds an application as the API returns it (with `allowedNext`). */
export function anApplication(overrides: Partial<Application> = {}): Application {
  const status = overrides.status ?? 'APPLIED';
  const id = `00000000-0000-4000-8000-${String(nextId++).padStart(12, '0')}`;
  return {
    id,
    company: 'Acme',
    position: 'Junior Backend Developer',
    status,
    appliedAt: '2026-12-01',
    jobUrl: null,
    location: null,
    workMode: null,
    salaryRange: null,
    notes: null,
    contactName: null,
    contactEmail: null,
    source: null,
    followUpAt: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    allowedNext: ALLOWED_NEXT[status],
    ...overrides,
  };
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** The account the fake API knows by default; it starts signed in. */
export const ACCOUNT = {
  id: '00000000-0000-4000-9000-000000000001',
  email: 'ana.perez@gmail.com',
  password: 'correct horse battery',
  createdAt: '2026-12-01T09:00:00.000Z',
};

/**
 * Session cookies as the fake API sees them. `access`: the access cookie is valid.
 * `refresh`: what POST /auth/refresh does — `ok` renews the access cookie, `invalid`
 * answers 401, `stale` answers 200 but the access cookie still does not work.
 */
export interface FakeSession {
  access: boolean;
  refresh: 'ok' | 'invalid' | 'stale';
}

export interface FakeApi {
  fetch: ReturnType<typeof vi.fn>;
  /** Changes the session cookies (signed in by default). */
  setSession(session: Partial<FakeSession>): void;
  /** Holds the next `method url` request until the returned function is called. */
  holdNext(method: string, url: string): () => void;
  /** Makes the next `method url` request fail with this status, or with a network error. */
  failNext(method: string, url: string, status: number | 'network'): void;
  /** How many `method url` requests were sent. */
  calls(method: string, url: string): number;
  /** Makes the next status change answer with this status code and body. */
  failNextStatusChange(status: number, body: unknown): void;
  /** Holds the next status change until the returned function is called. */
  holdNextStatusChange(): () => void;
  /** Makes the next GET /applications answer with this status code. */
  failNextList(status: number): void;
  setHistory(id: string, history: StatusChange[]): void;
  /** What GET /insights answers from now on (`NO_INSIGHTS` by default). */
  setInsights(insights: Insights): void;
}

/**
 * Stubs `fetch` with an in-memory version of the JobTrack API, so the UI is
 * tested through real HTTP-shaped requests without a server.
 */
export function fakeApi(initial: Application[]): FakeApi {
  let applications = initial.map((application) => ({ ...application }));
  const histories = new Map<string, StatusChange[]>();
  let nextFailure: { status: number; body: unknown } | null = null;
  let hold: Promise<void> | null = null;
  let listFailure: number | null = null;
  let insights = NO_INSIGHTS;
  const session: FakeSession = { access: true, refresh: 'ok' };
  const accounts = new Map([[ACCOUNT.email, { ...ACCOUNT }]]);
  const holds = new Map<string, Promise<void>>();
  const failures = new Map<string, number | 'network'>();
  const user = (account: typeof ACCOUNT) => ({
    id: account.id,
    email: account.email,
    createdAt: account.createdAt,
  });
  const unauthorized = () =>
    json(401, { statusCode: 401, error: 'Unauthorized', message: 'Authentication required' });

  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const key = `${method} ${url}`;

    const held = holds.get(key);
    if (held) {
      holds.delete(key);
      await held;
    }
    const failure = failures.get(key);
    if (failure !== undefined) {
      failures.delete(key);
      if (failure === 'network') throw new TypeError('Failed to fetch');
      return json(failure, { statusCode: failure, message: 'Server error' });
    }

    if (url.startsWith('/api/auth/')) {
      const body = init?.body
        ? (JSON.parse(String(init.body)) as { email?: string; password?: string })
        : {};
      if (method === 'GET' && url === '/api/auth/me') {
        return session.access ? json(200, user(ACCOUNT)) : unauthorized();
      }
      if (method === 'POST' && url === '/api/auth/refresh') {
        if (session.refresh === 'invalid') {
          return json(401, {
            statusCode: 401,
            error: 'Unauthorized',
            message: 'Invalid refresh token',
          });
        }
        if (session.refresh === 'ok') session.access = true;
        return json(200, user(ACCOUNT));
      }
      if (method === 'POST' && url === '/api/auth/login') {
        const account = accounts.get(String(body.email).toLowerCase());
        if (!account || account.password !== body.password) {
          return json(401, {
            statusCode: 401,
            error: 'Unauthorized',
            message: 'Invalid email or password',
          });
        }
        Object.assign(session, { access: true, refresh: 'ok' });
        return json(200, user(account));
      }
      if (method === 'POST' && url === '/api/auth/register') {
        const email = String(body.email).toLowerCase();
        if (accounts.has(email)) {
          return json(409, {
            statusCode: 409,
            error: 'Conflict',
            message: 'Email already registered',
          });
        }
        const account = {
          id: '00000000-0000-4000-9000-000000000002',
          email,
          password: String(body.password),
          createdAt: '2026-12-02T09:00:00.000Z',
        };
        accounts.set(email, account);
        Object.assign(session, { access: true, refresh: 'ok' });
        return json(201, user(account));
      }
      if (method === 'POST' && url === '/api/auth/logout') {
        Object.assign(session, { access: false, refresh: 'invalid' });
        return new Response(null, { status: 204 });
      }
    }

    if (!session.access) return unauthorized();

    if (method === 'GET' && url === '/api/insights') return json(200, insights);

    if (method === 'GET' && url === '/api/applications') {
      if (listFailure !== null) {
        const status = listFailure;
        listFailure = null;
        return json(status, { statusCode: status, message: 'Server error' });
      }
      return json(200, applications);
    }

    if (method === 'POST' && url === '/api/applications') {
      const created = anApplication(JSON.parse(String(init?.body)) as Partial<Application>);
      applications = [created, ...applications];
      return json(201, created);
    }

    const one = url.match(/^\/api\/applications\/([^/]+)$/);
    if (one && (method === 'PATCH' || method === 'DELETE')) {
      const stored = applications.find((application) => application.id === one[1]);
      if (!stored) return json(404, { statusCode: 404, message: 'Not found' });
      const others = applications.filter((application) => application !== stored);
      if (method === 'DELETE') {
        applications = others;
        return new Response(null, { status: 204 });
      }
      const updated = {
        ...stored,
        ...(JSON.parse(String(init?.body)) as Partial<Application>),
      };
      applications = [updated, ...others];
      return json(200, updated);
    }

    const history = url.match(/^\/api\/applications\/([^/]+)\/status-history$/);
    if (method === 'GET' && history) return json(200, histories.get(history[1]) ?? []);

    const change = url.match(/^\/api\/applications\/([^/]+)\/status$/);
    if (method === 'PATCH' && change) {
      const failure = nextFailure;
      nextFailure = null;
      if (hold) {
        const waiting = hold;
        hold = null;
        await waiting;
      }
      if (failure) return json(failure.status, failure.body);
      const { status } = JSON.parse(String(init?.body)) as { status: ApplicationStatus };
      const updated = applications.find((application) => application.id === change[1]);
      if (!updated) return json(404, { statusCode: 404, message: 'Not found' });
      const moved = { ...updated, status, allowedNext: ALLOWED_NEXT[status] };
      applications = applications.map((application) =>
        application.id === moved.id ? moved : application,
      );
      return json(200, moved);
    }

    return json(500, { statusCode: 500, message: `Unexpected ${method} ${url}` });
  });

  vi.stubGlobal('fetch', fetch);
  return {
    fetch,
    setSession(changes) {
      Object.assign(session, changes);
    },
    holdNext(method, url) {
      let release = () => {};
      holds.set(
        `${method} ${url}`,
        new Promise((resolve) => {
          release = resolve;
        }),
      );
      return () => release();
    },
    failNext(method, url, status) {
      failures.set(`${method} ${url}`, status);
    },
    calls(method, url) {
      return fetch.mock.calls.filter(
        ([input, init]) =>
          String(input) === url && ((init as RequestInit)?.method ?? 'GET') === method,
      ).length;
    },
    failNextStatusChange(status, body) {
      nextFailure = { status, body };
    },
    setHistory(id, history) {
      histories.set(id, history);
    },
    setInsights(next) {
      insights = next;
    },
    holdNextStatusChange() {
      let release = () => {};
      hold = new Promise((resolve) => {
        release = resolve;
      });
      return () => release();
    },
    failNextList(status) {
      listFailure = status;
    },
  };
}
