/**
 * Typed client for the JobTrack API. Components never call `fetch` directly.
 * All URLs are relative (`/api/...`): in development Vite proxies them to the API.
 * Every call needs a session; an expired one is refreshed once (see `authorizedRequest`).
 */
import { authorizedRequest as request } from './http';

export { ApiError } from './http';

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

export const WORK_MODES = ['REMOTE', 'HYBRID', 'ONSITE'] as const;
export type WorkMode = (typeof WORK_MODES)[number];

export const APPLICATION_SOURCES = ['LINKEDIN', 'REFERRAL', 'COMPANY_SITE', 'OTHER'] as const;
export type ApplicationSource = (typeof APPLICATION_SOURCES)[number];

export interface Application {
  id: string;
  company: string;
  position: string;
  status: ApplicationStatus;
  /** Calendar date in `YYYY-MM-DD` format. */
  appliedAt: string;
  jobUrl: string | null;
  location: string | null;
  workMode: WorkMode | null;
  salaryRange: string | null;
  notes: string | null;
  contactName: string | null;
  contactEmail: string | null;
  source: ApplicationSource | null;
  /** Day to follow up on it, `YYYY-MM-DD`. The API sets it; `null` when no answer is expected. */
  followUpAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Statuses the API allows next, in pipeline order; empty for a final status. */
  allowedNext: ApplicationStatus[];
}

type RequiredField = 'company' | 'position' | 'status' | 'appliedAt';
type ServerField = 'id' | 'createdAt' | 'updatedAt' | 'allowedNext' | 'followUpAt';

/** Body of `POST /applications`. */
export type NewApplication = Pick<Application, RequiredField> &
  Partial<Omit<Application, RequiredField | ServerField>>;

/** Body of `PATCH /applications/:id`: `null` clears an optional field. */
export type ApplicationChanges = Partial<
  Omit<NewApplication, 'status'> & Pick<Application, 'followUpAt'>
>;

export interface StatusChange {
  id: string;
  applicationId: string;
  /** `null` for the initial status recorded when the application was created. */
  from: ApplicationStatus | null;
  to: ApplicationStatus;
  changedAt: string;
}

export function fetchApplications(): Promise<Application[]> {
  return request('/applications');
}

export function createApplication(data: NewApplication): Promise<Application> {
  return request('/applications', { method: 'POST', body: JSON.stringify(data) });
}

export function updateApplication(id: string, changes: ApplicationChanges): Promise<Application> {
  return request(`/applications/${id}`, { method: 'PATCH', body: JSON.stringify(changes) });
}

export function deleteApplication(id: string): Promise<void> {
  return request(`/applications/${id}`, { method: 'DELETE' });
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
