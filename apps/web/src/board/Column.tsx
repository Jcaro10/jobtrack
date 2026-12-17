import { useDroppable } from '@dnd-kit/core';
import type { Application, ApplicationStatus } from '../api/applications';
import { dropState, type DropState } from './board-state';
import { Card } from './Card';
import { EMPTY_MESSAGE, STATUS_LABEL } from './statuses';

export function DropNote({
  state,
  status,
  dragged,
  isOver,
}: {
  state: DropState;
  status: ApplicationStatus;
  dragged: Application | null;
  isOver: boolean;
}) {
  if (!dragged || state === 'idle') return null;
  const text =
    state === 'origin'
      ? 'Current status'
      : state === 'invalid'
        ? `Not allowed from ${STATUS_LABEL[dragged.status]}`
        : isOver
          ? `Release to move to ${STATUS_LABEL[status]}`
          : 'Drop to move here';
  return <p className="note">{text}</p>;
}

interface ColumnProps {
  status: ApplicationStatus;
  applications: Application[];
  dragged: Application | null;
  loading: boolean;
  onOpen: (id: string) => void;
}

export function Column({ status, applications, dragged, loading, onOpen }: ColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const state = dropState(status, dragged);
  const headingId = `col-${status}`;

  return (
    <section
      ref={setNodeRef}
      className={`col st-${status.toLowerCase()} is-${state}${isOver ? ' is-over' : ''}`}
      aria-labelledby={headingId}
      aria-busy={loading || undefined}
    >
      <h2 className="col-h" id={headingId}>
        <span className="dot" aria-hidden="true" />
        {STATUS_LABEL[status]} <span className="count">{loading ? '–' : applications.length}</span>
      </h2>
      <DropNote state={state} status={status} dragged={dragged} isOver={isOver} />
      <div className="list">
        {loading ? (
          <>
            <div className="card skeleton" aria-hidden="true" />
            <div className="card skeleton" aria-hidden="true" />
          </>
        ) : applications.length === 0 ? (
          <p className="empty">{EMPTY_MESSAGE[status]}</p>
        ) : (
          applications.map((application) => (
            <Card key={application.id} application={application} onOpen={onOpen} />
          ))
        )}
      </div>
    </section>
  );
}
