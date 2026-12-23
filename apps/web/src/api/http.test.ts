import { waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { anApplication, fakeApi } from '../test/api-mock';
import { fetchApplications, fetchStatusHistory } from './applications';
import { logout } from './auth';
import { ApiError, onSessionExpired } from './http';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('API client session handling', () => {
  it('reads an empty 204 answer without parsing JSON', async () => {
    const api = fakeApi([]);

    await expect(logout()).resolves.toBeUndefined();
    expect(api.calls('POST', '/api/auth/logout')).toBe(1);
  });

  it('shares one refresh between concurrent 401s and retries both requests once', async () => {
    const acme = anApplication({ company: 'Acme' });
    const api = fakeApi([acme]);
    api.setSession({ access: false, refresh: 'ok' });
    const release = api.holdNext('POST', '/api/auth/refresh');
    const expired = vi.fn();
    const unsubscribe = onSessionExpired(expired);

    const both = Promise.all([fetchApplications(), fetchStatusHistory(acme.id)]);
    await waitFor(() => expect(api.calls('POST', '/api/auth/refresh')).toBe(1));
    // Give the second 401 time to be handled while the first refresh is still in flight.
    await new Promise((resolve) => setTimeout(resolve, 30));
    release();

    const [list, history] = await both;
    unsubscribe();
    expect(list.map((application) => application.company)).toEqual(['Acme']);
    expect(history).toEqual([]);
    expect(api.calls('POST', '/api/auth/refresh')).toBe(1);
    expect(api.calls('GET', '/api/applications')).toBe(2);
    expect(api.calls('GET', `/api/applications/${acme.id}/status-history`)).toBe(2);
    expect(expired).not.toHaveBeenCalled();
  });

  it('waits for a refresh in progress in another tab before sending its own', async () => {
    const api = fakeApi([]);
    api.setSession({ access: false, refresh: 'ok' });
    // jsdom has no Web Locks: a minimal exclusive queue, shared by both "tabs".
    let queue: Promise<unknown> = Promise.resolve();
    const request = (_name: string, task: () => Promise<unknown>) => (queue = queue.then(task));
    vi.stubGlobal('navigator', { locks: { request } });
    // Each tab loads its own copy of the module, so they share no in-memory state.
    vi.resetModules();
    const tabA = await import('./http');
    vi.resetModules();
    const tabB = await import('./http');
    const release = api.holdNext('POST', '/api/auth/refresh');

    const first = tabA.refreshSession();
    const second = tabB.refreshSession();
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(api.calls('POST', '/api/auth/refresh')).toBe(1);

    release();
    expect(await first).not.toBeNull();
    expect(await second).not.toBeNull();
    expect(api.calls('POST', '/api/auth/refresh')).toBe(2);
  });

  it('reports the session as expired when the refresh fails, without retrying', async () => {
    const api = fakeApi([]);
    api.setSession({ access: false, refresh: 'invalid' });
    const expired = vi.fn();
    const unsubscribe = onSessionExpired(expired);

    const error = await fetchApplications().catch((caught: unknown) => caught);
    unsubscribe();

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(401);
    expect(api.calls('POST', '/api/auth/refresh')).toBe(1);
    expect(api.calls('GET', '/api/applications')).toBe(1);
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it('stops after one retry when the retried request still answers 401', async () => {
    const api = fakeApi([]);
    api.setSession({ access: false, refresh: 'stale' });
    const expired = vi.fn();
    const unsubscribe = onSessionExpired(expired);

    const error = await fetchApplications().catch((caught: unknown) => caught);
    await new Promise((resolve) => setTimeout(resolve, 30));
    unsubscribe();

    expect((error as ApiError).status).toBe(401);
    expect(api.calls('POST', '/api/auth/refresh')).toBe(1);
    expect(api.calls('GET', '/api/applications')).toBe(2);
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it('does not refresh for errors other than 401', async () => {
    const api = fakeApi([]);
    api.failNextList(500);

    await expect(fetchApplications()).rejects.toMatchObject({ status: 500 });
    expect(api.calls('POST', '/api/auth/refresh')).toBe(0);
  });
});
