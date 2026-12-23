/**
 * Status pipeline of an application, modeled with the State pattern.
 *
 * Each status is an object that knows which statuses can follow it. The rest of
 * the code asks the current state instead of spreading `if`/`switch` rules
 * around: adding a status or changing its rules touches a single class.
 */
import type { ApplicationStatus } from '../application.js';

/** Raised when the pipeline does not allow moving from one status to another. */
export class InvalidStatusTransitionError extends Error {
  constructor(
    readonly from: ApplicationStatus,
    readonly to: ApplicationStatus,
  ) {
    const allowed = statusStateOf(from).allowedNext;
    super(
      `Cannot change status from ${from} to ${to}. ` +
        (allowed.length > 0 ? `Allowed: ${allowed.join(', ')}` : `${from} is a final status`),
    );
    this.name = 'InvalidStatusTransitionError';
  }
}

export abstract class ApplicationStatusState {
  abstract readonly status: ApplicationStatus;

  /** Statuses this one can move to, in pipeline order. */
  abstract readonly allowedNext: readonly ApplicationStatus[];

  /** Days to wait for an answer before following up; `null` when none is expected. */
  abstract readonly followUpDays: number | null;

  /** A final status cannot change anymore. */
  get isFinal(): boolean {
    return this.allowedNext.length === 0;
  }

  canTransitionTo(target: ApplicationStatus): boolean {
    return this.allowedNext.includes(target);
  }

  /** Returns the next state, or throws {@link InvalidStatusTransitionError}. */
  transitionTo(target: ApplicationStatus): ApplicationStatusState {
    if (!this.canTransitionTo(target)) {
      throw new InvalidStatusTransitionError(this.status, target);
    }
    return statusStateOf(target);
  }
}

/** Once the company has answered, silence is shorter than after applying. */
const STAGE_FOLLOW_UP_DAYS = 5;

class WishlistState extends ApplicationStatusState {
  readonly status = 'WISHLIST';
  readonly allowedNext = ['APPLIED', 'WITHDRAWN'] as const;
  readonly followUpDays = null;
}

class AppliedState extends ApplicationStatusState {
  readonly status = 'APPLIED';
  readonly followUpDays = 7;
  readonly allowedNext = [
    'SCREENING',
    'TECHNICAL_INTERVIEW',
    'FINAL_INTERVIEW',
    'OFFER',
    'REJECTED',
    'WITHDRAWN',
  ] as const;
}

class ScreeningState extends ApplicationStatusState {
  readonly status = 'SCREENING';
  readonly followUpDays = STAGE_FOLLOW_UP_DAYS;
  readonly allowedNext = [
    'TECHNICAL_INTERVIEW',
    'FINAL_INTERVIEW',
    'OFFER',
    'REJECTED',
    'WITHDRAWN',
  ] as const;
}

class TechnicalInterviewState extends ApplicationStatusState {
  readonly status = 'TECHNICAL_INTERVIEW';
  readonly followUpDays = STAGE_FOLLOW_UP_DAYS;
  readonly allowedNext = ['FINAL_INTERVIEW', 'OFFER', 'REJECTED', 'WITHDRAWN'] as const;
}

class FinalInterviewState extends ApplicationStatusState {
  readonly status = 'FINAL_INTERVIEW';
  readonly followUpDays = STAGE_FOLLOW_UP_DAYS;
  readonly allowedNext = ['OFFER', 'REJECTED', 'WITHDRAWN'] as const;
}

class OfferState extends ApplicationStatusState {
  readonly status = 'OFFER';
  readonly followUpDays = STAGE_FOLLOW_UP_DAYS;
  readonly allowedNext = ['ACCEPTED', 'REJECTED', 'WITHDRAWN'] as const;
}

/** Shared by ACCEPTED, REJECTED and WITHDRAWN: the pipeline ends there. */
class FinalState extends ApplicationStatusState {
  readonly allowedNext = [] as const;
  readonly followUpDays = null;

  constructor(readonly status: ApplicationStatus) {
    super();
  }
}

/** One immutable instance per status; states hold no per-application data. */
const STATES: Record<ApplicationStatus, ApplicationStatusState> = {
  WISHLIST: new WishlistState(),
  APPLIED: new AppliedState(),
  SCREENING: new ScreeningState(),
  TECHNICAL_INTERVIEW: new TechnicalInterviewState(),
  FINAL_INTERVIEW: new FinalInterviewState(),
  OFFER: new OfferState(),
  ACCEPTED: new FinalState('ACCEPTED'),
  REJECTED: new FinalState('REJECTED'),
  WITHDRAWN: new FinalState('WITHDRAWN'),
};

export function statusStateOf(status: ApplicationStatus): ApplicationStatusState {
  return STATES[status];
}
