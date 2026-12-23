import type { ApplicationSource, ApplicationStatus } from './applications';
import { authorizedRequest as request } from './http';

/** Answer of `GET /insights`. */
export interface Insights {
  /** Applications that left the wishlist. The next three count how many of them got that far. */
  sent: number;
  replied: number;
  interviewed: number;
  offered: number;
  /** In pipeline order. `medianDays` is `null` until an application leaves the stage. */
  stages: { status: ApplicationStatus; finished: number; medianDays: number | null }[];
  /** Most used first; `null` groups the applications without a source. */
  sources: { source: ApplicationSource | null; sent: number; replied: number }[];
}

export function fetchInsights(): Promise<Insights> {
  return request('/insights');
}
