import type { ApplicationSource, ApplicationStatus, WorkMode } from '../api/applications';

/** Columns of the board, in pipeline order. */
export const ACTIVE_STATUSES = [
  'WISHLIST',
  'APPLIED',
  'SCREENING',
  'TECHNICAL_INTERVIEW',
  'FINAL_INTERVIEW',
  'OFFER',
] as const satisfies readonly ApplicationStatus[];

/** Final statuses, grouped in the "Closed" lane. */
export const CLOSED_STATUSES = [
  'ACCEPTED',
  'REJECTED',
  'WITHDRAWN',
] as const satisfies readonly ApplicationStatus[];

/** A final status ends the pipeline: nothing can follow it. */
export function isFinalStatus(status: ApplicationStatus): boolean {
  return (CLOSED_STATUSES as readonly ApplicationStatus[]).includes(status);
}

export const STATUS_LABEL: Record<ApplicationStatus, string> = {
  WISHLIST: 'Wishlist',
  APPLIED: 'Applied',
  SCREENING: 'Screening',
  TECHNICAL_INTERVIEW: 'Technical interview',
  FINAL_INTERVIEW: 'Final interview',
  OFFER: 'Offer',
  ACCEPTED: 'Accepted',
  REJECTED: 'Rejected',
  WITHDRAWN: 'Withdrawn',
};

export const WORK_MODE_LABEL: Record<WorkMode, string> = {
  REMOTE: 'Remote',
  HYBRID: 'Hybrid',
  ONSITE: 'On-site',
};

export const SOURCE_LABEL: Record<ApplicationSource, string> = {
  LINKEDIN: 'LinkedIn',
  REFERRAL: 'Referral',
  COMPANY_SITE: 'Company site',
  OTHER: 'Other',
};

export const EMPTY_MESSAGE: Record<ApplicationStatus, string> = {
  WISHLIST: 'Save jobs you plan to apply to.',
  APPLIED: 'No applications sent yet.',
  SCREENING: 'No screening calls yet.',
  TECHNICAL_INTERVIEW: 'No technical interviews yet.',
  FINAL_INTERVIEW: 'No final interviews yet.',
  OFFER: 'No offers yet.',
  ACCEPTED: 'No accepted offers yet.',
  REJECTED: 'No rejections.',
  WITHDRAWN: 'Nothing withdrawn.',
};

const DATE_FORMAT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

/** `YYYY-MM-DD` or an ISO timestamp → "Dec 1, 2026". */
export function formatDate(value: string): string {
  const date = value.length === 10 ? new Date(`${value}T00:00:00.000Z`) : new Date(value);
  return DATE_FORMAT.format(date);
}

/** Wishlist cards were only saved, not sent yet. */
export function dateLabel(status: ApplicationStatus, appliedAt: string): string {
  return `${status === 'WISHLIST' ? 'Added' : 'Applied'} ${formatDate(appliedAt)}`;
}
