import { useDroppable } from '@dnd-kit/core';
import { useState } from 'react';
import type { Application, ApplicationStatus } from '../api/applications';
import { Card } from './Card';
import { dropState } from './board-state';
import { DropNote } from './Column';
import { CLOSED_STATUSES, EMPTY_MESSAGE, STATUS_LABEL } from './statuses';

interface ClosedLaneProps {
  applicationsByStatus: Record<ApplicationStatus, Application[]>;
  dragged: Application | null;
  loading: boolean;
  onOpen: (id: string) => void;
}

/**
 * Final statuses folded into one lane to keep the six active columns on screen.
 * While a card is dragged, every group opens as a drop zone.
 */
export function ClosedLane({ applicationsByStatus, dragged, loading, onOpen }: ClosedLaneProps) {
  const [expanded, setExpanded] = useState<Partial<Record<ApplicationStatus, boolean>>>({});
  const total = CLOSED_STATUSES.reduce(
    (sum, status) => sum + applicationsByStatus[status].length,
    0,
  );

  return (
    <section className="closed" aria-labelledby="closed-h" aria-busy={loading || undefined}>
      <h2 id="closed-h" className="col-h">
        Closed <span className="count">{loading ? '–' : total}</span>
      </h2>
      <p className="closed-sub">Accepted, rejected and withdrawn applications.</p>
      {CLOSED_STATUSES.map((status) => (
        <ClosedGroup
          key={status}
          status={status}
          applications={applicationsByStatus[status]}
          dragged={dragged}
          open={Boolean(dragged) || Boolean(expanded[status])}
          onToggle={() => setExpanded((current) => ({ ...current, [status]: !current[status] }))}
          onOpen={onOpen}
        />
      ))}
    </section>
  );
}

interface ClosedGroupProps {
  status: ApplicationStatus;
  applications: Application[];
  dragged: Application | null;
  open: boolean;
  onToggle: () => void;
  onOpen: (id: string) => void;
}

function ClosedGroup({ status, applications, dragged, open, onToggle, onOpen }: ClosedGroupProps) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const state = dropState(status, dragged);
  const listId = `closed-${status}`;

  return (
    <div
      ref={setNodeRef}
      className={`grp st-${status.toLowerCase()} is-${state}${isOver ? ' is-over' : ''}`}
    >
      <button
        type="button"
        className="grp-btn"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`Closed lane: ${STATUS_LABEL[status]} (${applications.length})`}
        onClick={onToggle}
      >
        <span className="dot" aria-hidden="true" />
        <span>{`${STATUS_LABEL[status]} · ${applications.length}`}</span>
        <span className="chev" aria-hidden="true">
          ▾
        </span>
      </button>
      <DropNote state={state} status={status} dragged={dragged} isOver={isOver} />
      {open && (
        <div className="list" id={listId}>
          {applications.length === 0 ? (
            <p className="empty">{EMPTY_MESSAGE[status]}</p>
          ) : (
            applications.map((application) => (
              <Card key={application.id} application={application} onOpen={onOpen} />
            ))
          )}
        </div>
      )}
    </div>
  );
}
