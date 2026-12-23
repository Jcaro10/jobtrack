import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import type { Application, ApplicationStatus } from '../api/applications';
import { useStatusHistory } from './queries';
import {
  SOURCE_LABEL,
  STATUS_LABEL,
  WORK_MODE_LABEL,
  dateLabel,
  formatDate,
  isFinalStatus,
} from './statuses';

const FOCUSABLE = 'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

interface DetailDialogProps {
  application: Application;
  onClose: () => void;
  onMove: (application: Application, status: ApplicationStatus) => void;
}

/** Centered two-pane dialog: facts and moves on the left, status history on the right. */
export function DetailDialog({ application, onClose, onMove }: DetailDialogProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const { id } = application;

  useEffect(() => {
    closeRef.current?.focus();
    // Give focus back to the card the dialog was opened from.
    return () => {
      document.querySelector<HTMLElement>(`[data-card-id="${id}"]`)?.focus();
    };
  }, [id]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    // Modal dialog: Tab and Shift+Tab cycle inside it instead of reaching the board.
    const focusable = [...event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const { jobUrl, workMode, source } = application;
  const facts: [string, ReactNode][] = [
    ['Position', application.position],
    ['Status', STATUS_LABEL[application.status]],
    ['Date', dateLabel(application.status, application.appliedAt)],
    [
      'Job link',
      jobUrl && (
        <a href={jobUrl} target="_blank" rel="noreferrer">
          {jobUrl}
        </a>
      ),
    ],
    ['Location', application.location],
    ['Work mode', workMode && WORK_MODE_LABEL[workMode]],
    ['Salary', application.salaryRange],
    ['Source', source && SOURCE_LABEL[source]],
    ['Contact', application.contactName],
    ['Email', application.contactEmail],
    ['Notes', application.notes],
  ];

  return (
    <div className="scrim" onClick={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        onKeyDown={onKeyDown}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="dialog-h">
          <h2 id="dialog-title">{application.company}</h2>
          <button
            ref={closeRef}
            type="button"
            className="icon-btn"
            aria-label="Close details"
            onClick={onClose}
          >
            ×
          </button>
        </header>
        <div className="dialog-body">
          <div className="pane">
            <h3>Details</h3>
            <dl className="facts">
              {facts
                .filter(([, value]) => value)
                .map(([term, value]) => (
                  <div key={term}>
                    <dt>{term}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
            </dl>
            <h3>Move</h3>
            {isFinalStatus(application.status) ? (
              <p className="muted">{`${STATUS_LABEL[application.status]} is a final status.`}</p>
            ) : application.allowedNext.length === 0 ? (
              // A non-final status with no moves is an optimistic move waiting for the API
              // (see moveApplication in board-state.ts).
              <p className="muted">Saving the move…</p>
            ) : (
              <div className="moves">
                {application.allowedNext.map((status) => (
                  <button
                    key={status}
                    type="button"
                    className="btn"
                    onClick={() => onMove(application, status)}
                  >
                    {`Move to ${STATUS_LABEL[status]}`}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="pane">
            <h3>Status history</h3>
            <History id={id} />
          </div>
        </div>
      </div>
    </div>
  );
}

function History({ id }: { id: string }) {
  const history = useStatusHistory(id);

  if (history.isPending) return <p className="muted">Loading history…</p>;
  if (history.isError) return <p className="muted">Couldn't load the history.</p>;

  return (
    <ol className="timeline">
      {history.data.map((change) => (
        <li key={change.id}>
          <span className="tl-what">
            {change.from === null
              ? `Created as ${STATUS_LABEL[change.to]}`
              : `${STATUS_LABEL[change.from]} → ${STATUS_LABEL[change.to]}`}
          </span>
          <time className="tl-when" dateTime={change.changedAt}>
            {formatDate(change.changedAt)}
          </time>
        </li>
      ))}
    </ol>
  );
}
