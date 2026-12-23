import type { Application, ApplicationChanges, NewApplication } from '../api/applications';
import { EMAIL_ERROR, EMAIL_PATTERN } from '../email';

/** What the form fields hold: always text, empty when not filled in. */
export type FormValues = Record<keyof NewApplication, string>;
export type FormErrors = Partial<FormValues>;

/** Maximum lengths the API accepts (CreateApplicationDto). */
export const MAX_LENGTH = {
  company: 200,
  position: 200,
  jobUrl: 2048,
  location: 200,
  salaryRange: 100,
  notes: 5000,
  contactName: 200,
  contactEmail: 320,
} as const;

export function emptyForm(): FormValues {
  return {
    company: '',
    position: '',
    status: 'WISHLIST',
    appliedAt: today(),
    jobUrl: '',
    location: '',
    workMode: '',
    salaryRange: '',
    source: '',
    contactName: '',
    contactEmail: '',
    notes: '',
  };
}

export function toFormValues(application: Application): FormValues {
  return {
    company: application.company,
    position: application.position,
    status: application.status,
    appliedAt: application.appliedAt,
    jobUrl: application.jobUrl ?? '',
    location: application.location ?? '',
    workMode: application.workMode ?? '',
    salaryRange: application.salaryRange ?? '',
    source: application.source ?? '',
    contactName: application.contactName ?? '',
    contactEmail: application.contactEmail ?? '',
    notes: application.notes ?? '',
  };
}

/** Whether any field under "More details" is filled in. */
export function hasDetails(values: FormValues): boolean {
  const { location, workMode, salaryRange, source, contactName, contactEmail, notes } = values;
  return [location, workMode, salaryRange, source, contactName, contactEmail, notes].some(Boolean);
}

/** The user's calendar day; `toISOString` would give the UTC one. */
function today(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Mirrors the API rules, so mistakes show next to their field before sending. */
export function validate(values: FormValues): FormErrors {
  const errors: FormErrors = {};
  if (!values.company.trim()) errors.company = 'Enter the company';
  if (!values.position.trim()) errors.position = 'Enter the position';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.appliedAt)) errors.appliedAt = 'Enter a date';
  const jobUrl = values.jobUrl.trim();
  if (jobUrl && !isWebLink(jobUrl))
    errors.jobUrl = 'Enter a full link like https://example.com/job';
  const contactEmail = values.contactEmail.trim();
  if (contactEmail && !EMAIL_PATTERN.test(contactEmail)) errors.contactEmail = EMAIL_ERROR;
  return errors;
}

function isWebLink(value: string): boolean {
  if (/\s/.test(value) || !/^https?:\/\//i.test(value) || !URL.canParse(value)) return false;
  return new URL(value).hostname.includes('.');
}

/** The request body: trimmed, without the optional fields left empty. */
export function toNewApplication(values: FormValues): NewApplication {
  const filled = Object.entries(values)
    .map(([field, value]) => [field, value.trim()])
    .filter(([, value]) => value);
  // `validate` guarantees the required fields; the selects only offer valid options.
  return Object.fromEntries(filled) as unknown as NewApplication;
}

/** Only the fields the user changed, so an edit never overwrites the others. */
export function toChanges(initial: FormValues, values: FormValues): ApplicationChanges {
  const changed = Object.entries(values)
    .filter(([field, value]) => value !== initial[field as keyof FormValues])
    .map(([field, value]) => [field, value.trim() || null]);
  // `validate` guarantees the required fields are not empty; the form does not edit the status.
  return Object.fromEntries(changed) as ApplicationChanges;
}
