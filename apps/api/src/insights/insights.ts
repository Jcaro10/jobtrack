import type {
  ApplicationSource,
  ApplicationStatus,
  ApplicationTimeline,
} from '../applications/application.js';

/** Stages whose duration is worth knowing; the wishlist waits for the user, not the company. */
const TIMED_STAGES = [
  'APPLIED',
  'SCREENING',
  'TECHNICAL_INTERVIEW',
  'FINAL_INTERVIEW',
  'OFFER',
] as const satisfies readonly ApplicationStatus[];

const OFFERED: readonly ApplicationStatus[] = ['OFFER', 'ACCEPTED'];
/** Stages can be skipped, so reaching a later one counts too. */
const INTERVIEWED: readonly ApplicationStatus[] = [
  'SCREENING',
  'TECHNICAL_INTERVIEW',
  'FINAL_INTERVIEW',
  ...OFFERED,
];
/** A rejection is also an answer. */
const REPLIED: readonly ApplicationStatus[] = [...INTERVIEWED, 'REJECTED'];

export interface StageInsight {
  status: ApplicationStatus;
  /** Applications that have already left the stage. */
  finished: number;
  /** Median of whole days spent in it; `null` when none has left it. */
  medianDays: number | null;
}

export interface SourceInsight {
  /** `null` groups the applications without a source. */
  source: ApplicationSource | null;
  sent: number;
  replied: number;
}

export interface Insights {
  sent: number;
  replied: number;
  interviewed: number;
  offered: number;
  /** Every timed stage, in pipeline order. */
  stages: StageInsight[];
  /** Sources with something sent, most used first. */
  sources: SourceInsight[];
}

export function computeInsights(timelines: ApplicationTimeline[]): Insights {
  const sent = timelines.filter(wasSent);
  return {
    sent: sent.length,
    replied: countReached(sent, REPLIED),
    interviewed: countReached(sent, INTERVIEWED),
    offered: countReached(sent, OFFERED),
    stages: TIMED_STAGES.map((status) => {
      const days = sent.flatMap((timeline) => daysIn(status, timeline) ?? []);
      return { status, finished: days.length, medianDays: median(days) };
    }),
    sources: bySource(sent),
  };
}

/** Left the wishlist for anything but WITHDRAWN, or was never in it. */
function wasSent({ changes }: ApplicationTimeline): boolean {
  const first = changes.find(({ to }) => to !== 'WISHLIST');
  return first !== undefined && !(first !== changes[0] && first.to === 'WITHDRAWN');
}

function countReached(
  timelines: ApplicationTimeline[],
  statuses: readonly ApplicationStatus[],
): number {
  return timelines.filter(({ changes }) => changes.some(({ to }) => statuses.includes(to))).length;
}

/** Whole days (UTC) in a stage; `null` when it was skipped or has not finished. */
function daysIn(status: ApplicationStatus, timeline: ApplicationTimeline): number | null {
  const { appliedAt, changes } = timeline;
  const index = changes.findIndex(({ to }) => to === status);
  const next = changes[index + 1];
  if (index === -1 || !next) return null;
  // Added after applying: the wait began on the application date. After a wishlist, `appliedAt`
  // is the day it was saved, so the wait began with the move.
  const start =
    status === 'APPLIED' && index === 0 ? new Date(appliedAt) : changes[index].changedAt;
  return Math.max(0, utcDay(next.changedAt) - utcDay(start));
}

function utcDay(date: Date): number {
  return Math.floor(date.getTime() / 86_400_000);
}

/** Rounded to whole days. */
function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]
    : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

function bySource(sent: ApplicationTimeline[]): SourceInsight[] {
  const groups = new Map<ApplicationSource | null, ApplicationTimeline[]>();
  for (const timeline of sent) {
    groups.set(timeline.source, [...(groups.get(timeline.source) ?? []), timeline]);
  }
  return [...groups]
    .map(([source, group]) => ({
      source,
      sent: group.length,
      replied: countReached(group, REPLIED),
    }))
    .sort((a, b) => b.sent - a.sent);
}
