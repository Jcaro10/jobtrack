import { APPLICATION_STATUSES, type ApplicationStatus } from '../application.js';
import { InvalidStatusTransitionError, statusStateOf } from './application-status-state.js';

/** The allowed transitions, written exactly as the business rule (Phase 2, S2). */
const ALLOWED: Record<ApplicationStatus, ApplicationStatus[]> = {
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

const ALL_PAIRS = APPLICATION_STATUSES.flatMap((from) =>
  APPLICATION_STATUSES.map((to) => ({ from, to, allowed: ALLOWED[from].includes(to) })),
);

describe('application status states', () => {
  it.each(APPLICATION_STATUSES)('statusStateOf(%s) returns the state for that status', (status) => {
    expect(statusStateOf(status).status).toBe(status);
  });

  it.each(ALL_PAIRS.filter((pair) => pair.allowed))('allows $from → $to', ({ from, to }) => {
    expect(statusStateOf(from).canTransitionTo(to)).toBe(true);
    expect(statusStateOf(from).transitionTo(to).status).toBe(to);
  });

  it.each(ALL_PAIRS.filter((pair) => !pair.allowed))('rejects $from → $to', ({ from, to }) => {
    expect(statusStateOf(from).canTransitionTo(to)).toBe(false);
    expect(() => statusStateOf(from).transitionTo(to)).toThrow(
      new InvalidStatusTransitionError(from, to),
    );
  });

  it('explains the rejected transition and the allowed ones in the error message', () => {
    expect(new InvalidStatusTransitionError('OFFER', 'WISHLIST').message).toBe(
      'Cannot change status from OFFER to WISHLIST. Allowed: ACCEPTED, REJECTED, WITHDRAWN',
    );
    expect(new InvalidStatusTransitionError('REJECTED', 'OFFER').message).toBe(
      'Cannot change status from REJECTED to OFFER. REJECTED is a final status',
    );
  });

  it.each(['ACCEPTED', 'REJECTED', 'WITHDRAWN'] as const)('%s is final', (status) => {
    expect(statusStateOf(status).isFinal).toBe(true);
  });

  it.each(APPLICATION_STATUSES.filter((status) => ALLOWED[status].length > 0))(
    '%s is not final',
    (status) => {
      expect(statusStateOf(status).isFinal).toBe(false);
    },
  );
});
