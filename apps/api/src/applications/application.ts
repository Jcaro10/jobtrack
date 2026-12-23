/**
 * Domain model of a job application. It does not depend on Prisma, so the
 * business logic and its tests stay independent from the database.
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
  /** Day to follow up on it, `YYYY-MM-DD`; `null` when there is nothing to wait for. */
  followUpAt: string | null;
  createdAt: Date;
  updatedAt: Date;
}

type OptionalFields =
  | 'jobUrl'
  | 'location'
  | 'workMode'
  | 'salaryRange'
  | 'notes'
  | 'contactName'
  | 'contactEmail'
  | 'source'
  | 'followUpAt';

/** Data needed to create an application; optional fields may be omitted. */
export type NewApplication = Pick<Application, 'company' | 'position' | 'status' | 'appliedAt'> &
  Partial<Pick<Application, OptionalFields>>;

/**
 * Fields to change; `null` clears an optional field, omitted fields stay as they are.
 * The status is not here: it only changes through the status pipeline.
 */
export type ApplicationChanges = Partial<Omit<NewApplication, OptionalFields | 'status'>> &
  Partial<Pick<Application, OptionalFields>>;

/** One entry of the status history of an application. */
export interface StatusChange {
  id: string;
  applicationId: string;
  /** `null` for the initial status recorded when the application is created. */
  from: ApplicationStatus | null;
  to: ApplicationStatus;
  changedAt: Date;
}

/** What statistics need from an application: how it was found and when it reached each status. */
export interface ApplicationTimeline extends Pick<Application, 'source' | 'appliedAt'> {
  /** Oldest first; the first one is the initial status. */
  changes: Pick<StatusChange, 'to' | 'changedAt'>[];
}
