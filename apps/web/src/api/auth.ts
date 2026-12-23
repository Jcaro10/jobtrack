/** Auth endpoints. They never trigger the refresh-and-retry of `authorizedRequest`. */
import { request, type User } from './http';

export { refreshSession, type User } from './http';

export interface Credentials {
  email: string;
  password: string;
}

export function fetchMe(): Promise<User> {
  return request('/auth/me');
}

export function login(credentials: Credentials): Promise<User> {
  return request('/auth/login', { method: 'POST', body: JSON.stringify(credentials) });
}

export function register(credentials: Credentials): Promise<User> {
  return request('/auth/register', { method: 'POST', body: JSON.stringify(credentials) });
}

export function logout(): Promise<void> {
  return request('/auth/logout', { method: 'POST' });
}
