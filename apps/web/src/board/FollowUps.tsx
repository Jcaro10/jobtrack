import { useEffect, useRef } from 'react';
import type { Application } from '../api/applications';
import { errorText } from '../api/http';
import { addDays, daysBetween, today } from '../dates';
import { useSaveApplication } from './queries';
import { STATUS_LABEL } from './statuses';

const SNOOZE_DAYS = 7;

interface FollowUpsProps {
  applications: Application[];
  onView: (id: string) => void;
  onSnoozed: (application: Application) => void;
}

/** Applications whose follow-up day has come, longest overdue first. Hidden when there are none. */
export function FollowUps({ applications, onView, onSnoozed }: FollowUpsProps) {
  const now = today();
  const due = applications
    .filter(({ followUpAt }) => followUpAt !== null && followUpAt <= now)
    .sort((a, b) => a.followUpAt!.localeCompare(b.followUpAt!));
  if (due.length === 0) return null;

  return (
    <section className="follow-ups" aria-labelledby="follow-ups-h">
      <h2 id="follow-ups-h">
        Needs follow-up <span className="count">{due.length}</span>
      </h2>
      <ul>
        {due.map((application) => (
          <FollowUp
            key={application.id}
            application={application}
            overdue={daysBetween(application.followUpAt!, now)}
            onView={onView}
            onSnoozed={onSnoozed}
          />
        ))}
      </ul>
    </section>
  );
}

interface FollowUpProps extends Omit<FollowUpsProps, 'applications'> {
  application: Application;
  /** Days since the follow-up day; 0 is today. */
  overdue: number;
}

function FollowUp({ application, overdue, onView, onSnoozed }: FollowUpProps) {
  const { id, company, position, status } = application;
  const snooze = useSaveApplication();
  const snoozed = useRef(false);

  useEffect(
    () => () => {
      // The button that had the focus is gone with this row.
      if (snoozed.current) document.getElementById('board')?.focus();
    },
    [],
  );

  const onSnooze = async () => {
    if (snooze.isPending) return;
    try {
      const saved = await snooze.mutateAsync({
        id,
        changes: { followUpAt: addDays(today(), SNOOZE_DAYS) },
      });
      snoozed.current = true;
      onSnoozed(saved);
    } catch {
      // Shown below, from `snooze.error`.
    }
  };

  return (
    <li>
      <span className="follow-up-job">
        <b>{company}</b> <span className="position">{position}</span>
      </span>
      <span className="follow-up-due">
        {`${STATUS_LABEL[status]}, `}
        {overdue === 0 ? 'due today' : `${overdue} ${overdue === 1 ? 'day' : 'days'} overdue`}
      </span>
      <span className="follow-up-actions">
        <button
          type="button"
          className="btn"
          aria-label={`View ${company}`}
          onClick={() => onView(id)}
        >
          View
        </button>
        <button
          type="button"
          className="btn"
          aria-label={`Remind me in ${SNOOZE_DAYS} days about ${company}`}
          aria-disabled={snooze.isPending ? true : undefined}
          onClick={() => void onSnooze()}
        >
          {`Remind me in ${SNOOZE_DAYS} days`}
        </button>
      </span>
      {snooze.isError && (
        <span className="follow-up-error" role="alert">
          {`Couldn't postpone the reminder. ${errorText(snooze.error)}`}
        </span>
      )}
    </li>
  );
}
