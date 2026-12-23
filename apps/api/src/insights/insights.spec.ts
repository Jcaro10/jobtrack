import type { ApplicationStatus, ApplicationTimeline } from '../applications/application.js';
import { computeInsights } from './insights.js';

/** An application that reached each status on the given day of December 2026. */
function timeline(
  steps: [ApplicationStatus, number][],
  overrides: Partial<ApplicationTimeline> = {},
): ApplicationTimeline {
  return {
    source: null,
    appliedAt: '2026-12-01',
    changes: steps.map(([to, day]) => ({
      to,
      changedAt: new Date(Date.UTC(2026, 11, day, 15)),
    })),
    ...overrides,
  };
}

const stage = (timelines: ApplicationTimeline[], status: ApplicationStatus) =>
  computeInsights(timelines).stages.find((entry) => entry.status === status);

describe('computeInsights', () => {
  it('is all zeros without applications', () => {
    expect(computeInsights([])).toEqual({
      sent: 0,
      replied: 0,
      interviewed: 0,
      offered: 0,
      stages: [
        { status: 'APPLIED', finished: 0, medianDays: null },
        { status: 'SCREENING', finished: 0, medianDays: null },
        { status: 'TECHNICAL_INTERVIEW', finished: 0, medianDays: null },
        { status: 'FINAL_INTERVIEW', finished: 0, medianDays: null },
        { status: 'OFFER', finished: 0, medianDays: null },
      ],
      sources: [],
    });
  });

  it.each<[string, [ApplicationStatus, number][], number[]]>([
    // [sent, replied, interviewed, offered]
    ['saved only', [['WISHLIST', 1]], [0, 0, 0, 0]],
    [
      'withdrawn before applying',
      [
        ['WISHLIST', 1],
        ['WITHDRAWN', 2],
      ],
      [0, 0, 0, 0],
    ],
    ['waiting for an answer', [['APPLIED', 1]], [1, 0, 0, 0]],
    [
      'withdrawn without an answer',
      [
        ['APPLIED', 1],
        ['WITHDRAWN', 2],
      ],
      [1, 0, 0, 0],
    ],
    ['created as withdrawn', [['WITHDRAWN', 2]], [1, 0, 0, 0]],
    [
      'rejected right away: also an answer',
      [
        ['APPLIED', 1],
        ['REJECTED', 2],
      ],
      [1, 1, 0, 0],
    ],
    [
      'in screening',
      [
        ['APPLIED', 1],
        ['SCREENING', 2],
      ],
      [1, 1, 1, 0],
    ],
    [
      'rejected after an interview',
      [
        ['TECHNICAL_INTERVIEW', 1],
        ['REJECTED', 2],
      ],
      [1, 1, 1, 0],
    ],
    [
      'offered, skipping the interviews',
      [
        ['APPLIED', 1],
        ['OFFER', 2],
      ],
      [1, 1, 1, 1],
    ],
    ['created as accepted', [['ACCEPTED', 1]], [1, 1, 1, 1]],
  ])('counts an application %s', (_case, steps, expected) => {
    const { sent, replied, interviewed, offered } = computeInsights([timeline(steps)]);

    expect([sent, replied, interviewed, offered]).toEqual(expected);
  });

  it('takes the median of the finished stages, so one long wait does not distort it', () => {
    const screening = (days: number) =>
      timeline([
        ['SCREENING', 1],
        ['REJECTED', 1 + days],
      ]);

    expect(stage([screening(2), screening(90), screening(4)], 'SCREENING')).toEqual({
      status: 'SCREENING',
      finished: 3,
      medianDays: 4,
    });
    expect(stage([screening(2), screening(5)], 'SCREENING')?.medianDays).toBe(4); // 3.5, rounded
  });

  it('leaves out a stage that has not finished', () => {
    expect(stage([timeline([['SCREENING', 1]])], 'SCREENING')).toMatchObject({
      finished: 0,
      medianDays: null,
    });
  });

  it('counts Applied from the application date, not from when it was added', () => {
    const added = timeline(
      [
        ['APPLIED', 10],
        ['SCREENING', 12],
      ],
      { appliedAt: '2026-12-03' },
    );

    expect(stage([added], 'APPLIED')?.medianDays).toBe(9);
  });

  it('counts Applied from the move when it was in the wishlist', () => {
    const moved = timeline([
      ['WISHLIST', 1],
      ['APPLIED', 10],
      ['REJECTED', 12],
    ]);

    expect(stage([moved], 'APPLIED')?.medianDays).toBe(2);
  });

  it('never counts negative days when the application date is after the answer', () => {
    const odd = timeline(
      [
        ['APPLIED', 1],
        ['REJECTED', 2],
      ],
      { appliedAt: '2026-12-20' },
    );

    expect(stage([odd], 'APPLIED')?.medianDays).toBe(0);
  });

  it('groups replies by source, most used first, without unsent applications', () => {
    const waiting: [ApplicationStatus, number][] = [['APPLIED', 1]];
    const replied: [ApplicationStatus, number][] = [['SCREENING', 1]];

    const { sources } = computeInsights([
      timeline(replied, { source: 'REFERRAL' }),
      timeline(waiting, { source: 'LINKEDIN' }),
      timeline(replied, { source: 'LINKEDIN' }),
      timeline(waiting, { source: 'LINKEDIN' }),
      timeline(waiting),
      timeline(waiting),
      timeline([['WISHLIST', 1]], { source: 'OTHER' }),
    ]);

    expect(sources).toEqual([
      { source: 'LINKEDIN', sent: 3, replied: 1 },
      { source: null, sent: 2, replied: 0 },
      { source: 'REFERRAL', sent: 1, replied: 1 },
    ]);
  });
});
