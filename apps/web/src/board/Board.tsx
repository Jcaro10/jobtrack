import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { useMemo, useState } from 'react';
import {
  APPLICATION_STATUSES,
  type Application,
  type ApplicationStatus,
} from '../api/applications';
import { canDrop } from './board-state';
import { CardBody } from './Card';
import { ClosedLane } from './ClosedLane';
import { Column } from './Column';
import { DetailDialog } from './DetailDialog';
import { FollowUps } from './FollowUps';
import { useApplications, useChangeStatus } from './queries';
import { ACTIVE_STATUSES, STATUS_LABEL, formatDate } from './statuses';

interface MoveError {
  company: string;
  status: ApplicationStatus;
  message: string;
}

const isStatus = (value: unknown): value is ApplicationStatus =>
  (APPLICATION_STATUSES as readonly unknown[]).includes(value);

function groupByStatus(applications: Application[]): Record<ApplicationStatus, Application[]> {
  const groups = Object.fromEntries(
    APPLICATION_STATUSES.map((status) => [status, [] as Application[]]),
  ) as Record<ApplicationStatus, Application[]>;
  for (const application of applications) groups[application.status].push(application);
  return groups;
}

/** Kanban board: one column per active status plus the Closed lane. */
export function Board() {
  const applications = useApplications();
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** What just happened, for screen readers. */
  const [notice, setNotice] = useState('');
  const [moveError, setMoveError] = useState<MoveError | null>(null);
  const changeStatus = useChangeStatus((application, error) =>
    setMoveError({
      company: application.company,
      status: application.status,
      message: error.message,
    }),
  );

  const sensors = useSensors(
    // A small distance keeps plain clicks working (they open the details).
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // On touch screens a short press-and-hold starts the drag, so swiping still scrolls.
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, {
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    }),
  );

  const list = useMemo(() => applications.data ?? [], [applications.data]);
  const byStatus = useMemo(() => groupByStatus(list), [list]);
  const find = (id: unknown) => list.find((application) => application.id === id) ?? null;
  const dragged = find(draggedId);
  const selected = find(selectedId);
  const loading = applications.isPending;

  const move = (application: Application, status: ApplicationStatus) => {
    if (!canDrop(application, status)) return;
    setMoveError(null);
    changeStatus.mutate({ id: application.id, status });
  };

  const onDragStart = ({ active }: DragStartEvent) => setDraggedId(String(active.id));
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDraggedId(null);
    const application = find(active.id);
    if (application && over && isStatus(over.id)) move(application, over.id);
  };

  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      const application = find(active.id);
      if (!application) return '';
      const targets = application.allowedNext.map((status) => STATUS_LABEL[status]).join(', ');
      return `Picked up ${application.company}. It can move to: ${targets}.`;
    },
    onDragOver: ({ active, over }) => {
      const application = find(active.id);
      if (!application || !over || !isStatus(over.id)) return '';
      return canDrop(application, over.id)
        ? `Over ${STATUS_LABEL[over.id]}. Press Space to move here.`
        : `Over ${STATUS_LABEL[over.id]}. Not allowed from ${STATUS_LABEL[application.status]}.`;
    },
    onDragEnd: ({ active, over }) => {
      const application = find(active.id);
      if (!application || !over || !isStatus(over.id)) return 'Dropped. Nothing changed.';
      return canDrop(application, over.id)
        ? `Moved ${application.company} to ${STATUS_LABEL[over.id]}.`
        : `${application.company} stays in ${STATUS_LABEL[application.status]}.`;
    },
    onDragCancel: ({ active }) => `Move cancelled. ${find(active.id)?.company ?? ''} did not move.`,
  };

  // Only a failed first load replaces the board; if a later refresh fails, the
  // cards already loaded stay on screen.
  if (applications.isError && !applications.data) {
    return (
      <div className="board-error" role="alert">
        <p className="t">Couldn't load applications</p>
        <p>{applications.error.message}</p>
        <button type="button" className="btn" onClick={() => void applications.refetch()}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDraggedId(null)}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            'Press Space to pick up the application, arrow keys to move it to another status, ' +
            'Space to drop it there or Escape to cancel. Press Enter for details.',
        },
      }}
    >
      {loading && <p className="loading-msg">Loading applications…</p>}
      {moveError && (
        <div className="banner" role="alert">
          <p className="t">{`Couldn't move ${moveError.company}`}</p>
          <code>{moveError.message}</code>
          <p className="out">{`Nothing was changed; it is back in ${STATUS_LABEL[moveError.status]}.`}</p>
          <button
            type="button"
            className="icon-btn x"
            aria-label="Dismiss"
            onClick={() => setMoveError(null)}
          >
            ×
          </button>
        </div>
      )}
      <span className="visually-hidden" aria-live="polite">
        {notice}
      </span>
      <FollowUps
        applications={list}
        onView={setSelectedId}
        onSnoozed={({ company, followUpAt }) =>
          setNotice(`You will see ${company} again on ${formatDate(followUpAt!)}.`)
        }
      />
      <main
        id="board"
        tabIndex={-1}
        className={`layout${dragged ? ' is-dragging' : ''}`}
        aria-label="Applications by status"
      >
        {ACTIVE_STATUSES.map((status) => (
          <Column
            key={status}
            status={status}
            applications={byStatus[status]}
            dragged={dragged}
            loading={loading}
            onOpen={setSelectedId}
          />
        ))}
        <ClosedLane
          applicationsByStatus={byStatus}
          dragged={dragged}
          loading={loading}
          onOpen={setSelectedId}
        />
      </main>
      <DragOverlay>
        {dragged && (
          <div className="card is-lifted">
            <CardBody application={dragged} />
          </div>
        )}
      </DragOverlay>
      {selected && (
        <DetailDialog
          application={selected}
          onClose={() => setSelectedId(null)}
          onMove={move}
          onDeleted={({ company }) => setNotice(`Deleted ${company}.`)}
        />
      )}
    </DndContext>
  );
}
