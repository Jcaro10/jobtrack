import type { Application, ApplicationStatus } from './application.js';
import { statusStateOf } from './status/application-status-state.js';

/**
 * An application as the API returns it: the stored data plus the statuses it
 * can move to next. `allowedNext` is derived from the State pattern, never stored.
 */
export interface ApplicationView extends Application {
  /** Statuses the application can move to, in pipeline order; empty when final. */
  allowedNext: ApplicationStatus[];
}

export function toApplicationView(application: Application): ApplicationView {
  return { ...application, allowedNext: [...statusStateOf(application.status).allowedNext] };
}
