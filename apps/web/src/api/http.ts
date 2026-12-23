/**
 * HTTP core for the JobTrack API. Session cookies are `HttpOnly`: this code never
 * sees or stores a token; same-origin requests send the cookies automatically.
 */

/** The logged-in account as the API returns it. */
export interface User {
  id: string;
  email: string;
  createdAt: string;
}

/** An HTTP error from the API, carrying its status code and its `message`. */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/** What to tell the user: the API's own message, or that it could not be reached. */
export function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : "Couldn't reach JobTrack. Try again.";
}

/** One request, no session handling. Empty answers (such as `204`) resolve to `undefined`. */
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  if (!response.ok) throw new ApiError(response.status, await errorMessage(response));
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/** Nest error bodies look like `{ statusCode, message, error }`; `message` may be a list. */
async function errorMessage(response: Response): Promise<string> {
  const fallback = response.statusText || `Request failed with status ${response.status}`;
  try {
    const body = (await response.json()) as { message?: unknown };
    if (typeof body.message === 'string') return body.message;
    if (Array.isArray(body.message)) return body.message.join(', ');
  } catch {
    // Not JSON: keep the status text.
  }
  return fallback;
}

let refreshing: Promise<User | null> | null = null;

/**
 * Tabs share the session cookies but not `refreshing`, so a Web Lock makes them take
 * turns: the next tab sends the cookie the previous one just renewed. Browsers only
 * offer Web Locks on HTTPS and localhost; elsewhere tabs are not coordinated.
 */
function oneTabAtATime<T>(task: () => Promise<T>): Promise<T> {
  const locks = navigator.locks as LockManager | undefined;
  return locks ? locks.request('jobtrack-refresh', task) : task();
}

/**
 * Asks the API for a new access cookie. Single-flight: callers that arrive while a
 * refresh is in progress share it, because the API treats two refreshes with the
 * same token as theft and ends the session (ADR 0006). Resolves to `null` on failure.
 */
export function refreshSession(): Promise<User | null> {
  refreshing ??= oneTabAtATime(() => request<User>('/auth/refresh', { method: 'POST' }))
    .catch(() => null)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

const expiredListeners = new Set<() => void>();

/** Calls `listener` when a request cannot be authenticated even after a refresh. */
export function onSessionExpired(listener: () => void): () => void {
  expiredListeners.add(listener);
  return () => {
    expiredListeners.delete(listener);
  };
}

const isUnauthorized = (error: unknown) => error instanceof ApiError && error.status === 401;

/**
 * A request that needs a session. On `401` it refreshes once and retries once; if
 * the refresh fails or the retry still answers `401`, it reports the session as
 * expired and rethrows. It never loops.
 */
export async function authorizedRequest<T>(path: string, init?: RequestInit): Promise<T> {
  try {
    return await request<T>(path, init);
  } catch (error) {
    if (!isUnauthorized(error)) throw error;
    if (!(await refreshSession())) {
      expiredListeners.forEach((listener) => listener());
      throw error;
    }
  }
  try {
    return await request<T>(path, init);
  } catch (error) {
    if (isUnauthorized(error)) expiredListeners.forEach((listener) => listener());
    throw error;
  }
}
