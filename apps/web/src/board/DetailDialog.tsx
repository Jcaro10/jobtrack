import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Application, ApplicationStatus } from '../api/applications';
import { errorText } from '../api/http';
import { ApplicationDialog } from './ApplicationDialog';
import { useDeleteApplication, useStatusHistory } from './queries';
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
  onDeleted: (application: Application) => void;
}

/** Centered two-pane dialog: facts and moves on the left, status history on the right. */
export function DetailDialog({ application, onClose, onMove, onDeleted }: DetailDialogProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // Set once the user backs out of deleting, so focus returns to "Delete".
  const [kept, setKept] = useState(false);
  const remove = useDeleteApplication(onDeleted);
  const { id } = application;

  useEffect(() => {
    closeRef.current?.focus();
    // Give focus back to the card the dialog was opened from, or to the board if it was deleted.
    return () => {
      const card = document.querySelector<HTMLElement>(`[data-card-id="${id}"]`);
      (card ?? document.getElementById('board'))?.focus();
    };
  }, [id]);

  const requestClose = () => {
    if (!remove.isPending) onClose();
  };

  const keep = () => {
    if (remove.isPending) return;
    remove.reset();
    setKept(true);
    setConfirming(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      if (confirming) keep();
      else requestClose();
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

  const { jobUrl, workMode, source, followUpAt } = application;
  const facts: [string, ReactNode][] = [
    ['Position', application.position],
    ['Status', STATUS_LABEL[application.status]],
    ['Date', dateLabel(application.status, application.appliedAt)],
    ['Follow up', followUpAt && formatDate(followUpAt)],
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
    <>
      <div className="scrim" onClick={requestClose}>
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
              onClick={requestClose}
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
                      disabled={remove.isPending}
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
          <footer className="dialog-f">
            {remove.isError && (
              <div className="form-error" role="alert">
                <strong>Couldn't delete the application</strong>
                <span>{errorText(remove.error)}</span>
              </div>
            )}
            {/* Keys: otherwise React would reuse the buttons and `autoFocus` would not run. */}
            {confirming ? (
              <div key="confirm" className="form-actions">
                <p>{`Delete ${application.company} and its history? This can't be undone.`}</p>
                <button type="button" className="btn" autoFocus onClick={keep}>
                  Keep
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  aria-disabled={remove.isPending ? true : undefined}
                  onClick={() => {
                    if (!remove.isPending) remove.mutate(application);
                  }}
                >
                  {remove.isPending ? 'Deleting…' : 'Delete'}
                </button>
              </div>
            ) : (
              <div key="actions" className="form-actions is-split">
                <button
                  type="button"
                  className="btn btn-danger"
                  autoFocus={kept}
                  onClick={() => setConfirming(true)}
                >
                  Delete
                </button>
                <button type="button" className="btn" onClick={() => setEditing(true)}>
                  Edit
                </button>
              </div>
            )}
          </footer>
        </div>
      </div>
      {/* Outside the details, so its keys and clicks do not reach them. */}
      {editing && <ApplicationDialog application={application} onClose={() => setEditing(false)} />}
    </>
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
