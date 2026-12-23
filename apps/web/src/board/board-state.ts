import type { Application, ApplicationStatus } from '../api/applications';

/** A card may only be dropped on a status the API listed in `allowedNext`. */
export function canDrop(application: Application, target: ApplicationStatus): boolean {
  return application.allowedNext.includes(target);
}

export type DropState = 'idle' | 'origin' | 'valid' | 'invalid';

/** How a column or zone reacts to the card being dragged. */
export function dropState(status: ApplicationStatus, dragged: Application | null): DropState {
  if (!dragged) return 'idle';
  if (dragged.status === status) return 'origin';
  return canDrop(dragged, status) ? 'valid' : 'invalid';
}

/**
 * Optimistic version of the board after a move. The moved card gets no
 * `allowedNext` until the API answers, so it cannot be moved twice meanwhile,
 * and no follow-up: the move just dealt with it and the API sets the next one.
 */
export function moveApplication(
  applications: Application[],
  id: string,
  status: ApplicationStatus,
): Application[] {
  return applications.map((application) =>
    application.id === id
      ? { ...application, status, allowedNext: [], followUpAt: null }
      : application,
  );
}
