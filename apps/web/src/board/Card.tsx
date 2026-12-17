import { useDraggable } from '@dnd-kit/core';
import type { KeyboardEvent } from 'react';
import type { Application } from '../api/applications';
import { dateLabel, isFinalStatus } from './statuses';

const WORK_MODE: Record<NonNullable<Application['workMode']>, string> = {
  REMOTE: 'Remote',
  HYBRID: 'Hybrid',
  ONSITE: 'On-site',
};

interface CardProps {
  application: Application;
  onOpen: (id: string) => void;
}

/** The whole card is the drag handle; Enter (or a click) opens its details. */
export function Card({ application, onOpen }: CardProps) {
  const isFinal = isFinalStatus(application.status);
  // No moves while final, or while an optimistic move waits for the API.
  const canMove = application.allowedNext.length > 0;
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: application.id,
    disabled: !canMove,
  });

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    listeners?.onKeyDown?.(event);
    if (event.key === 'Enter' && !event.defaultPrevented) {
      // Without this, the same Enter would also press the dialog's focused Close button.
      event.preventDefault();
      onOpen(application.id);
    }
  };

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onKeyDown={onKeyDown}
      onClick={() => onOpen(application.id)}
      className={`card${isDragging ? ' is-dragging' : ''}`}
      data-card-id={application.id}
    >
      <CardBody application={application} />
      <span className="hint" aria-hidden="true">
        {isFinal
          ? 'Final status · Enter for details'
          : canMove
            ? 'Press Space to pick up · Enter for details'
            : 'Saving the move…'}
      </span>
    </div>
  );
}

/** Card content, shared with the drag overlay. */
export function CardBody({ application }: { application: Application }) {
  const meta = [application.location, application.workMode && WORK_MODE[application.workMode]]
    .filter(Boolean)
    .join(' · ');
  return (
    <>
      <span className="company">{application.company}</span>
      <span className="position">{application.position}</span>
      {meta && <span className="meta">{meta}</span>}
      <span className="date">{dateLabel(application.status, application.appliedAt)}</span>
    </>
  );
}
