/**
 * Typed client for the JobTrack API. Components never call `fetch` directly.
 * All URLs are relative (`/api/...`): in development Vite proxies them to the API.
 */

export const APPLICATION_STATUSES = [
  'WISHLIST',
  'APPLIED',
  'SCREENING',
  'TECHNICAL_INTERVIEW',
  'FINAL_INTERVIEW',
  'OFFER',
  'ACCEPTED',
  'REJECTED',
  'WITHDRAWN',
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export interface Application {
  id: string;
  company: string;
  position: string;
  status: ApplicationStatus;
  /** Calendar date in `YYYY-MM-DD` format. */
  appliedAt: string;
  jobUrl: string | null;
  location: string | null;
  workMode: 'REMOTE' | 'HYBRID' | 'ONSITE' | null;
  salaryRange: string | null;
  notes: string | null;
  contactName: string | null;
  contactEmail: string | null;
  source: 'LINKEDIN' | 'REFERRAL' | 'COMPANY_SITE' | 'OTHER' | null;
  createdAt: string;
  updatedAt: string;
  /** Statuses the API allows next, in pipeline order; empty for a final status. */
  allowedNext: ApplicationStatus[];
}

export interface StatusChange {
  id: string;
  applicationId: string;
  /** `null` for the initial status recorded when the application was created. */
  from: ApplicationStatus | null;
  to: ApplicationStatus;
  changedAt: string;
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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  if (!response.ok) throw new ApiError(response.status, await errorMessage(response));
  return (await response.json()) as T;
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

export function fetchApplications(): Promise<Application[]> {
  return request('/applications');
}

export function fetchStatusHistory(id: string): Promise<StatusChange[]> {
  return request(`/applications/${id}/status-history`);
}

export function changeStatus(id: string, status: ApplicationStatus): Promise<Application> {
  return request(`/applications/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}
