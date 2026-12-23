import type { ApplicationStatus } from './application.js';
import { statusStateOf } from './status/application-status-state.js';

/** Last day a `YYYY-MM-DD` date can hold. */
const MAX_DAY = '9999-12-31';

/** Today as `YYYY-MM-DD`, in UTC: the API does not know the user's time zone. */
export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * The day to follow up on an application that has been in `status` since `since`,
 * or `null` when that status expects no answer.
 */
export function followUpDate(status: ApplicationStatus, since: string): string | null {
  const days = statusStateOf(status).followUpDays;
  if (days === null) return null;
  const date = new Date(`${since}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.getUTCFullYear() > 9999 ? MAX_DAY : date.toISOString().slice(0, 10);
}
