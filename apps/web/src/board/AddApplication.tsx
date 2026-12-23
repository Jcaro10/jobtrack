import { useState } from 'react';
import { ApplicationDialog } from './ApplicationDialog';
import { STATUS_LABEL } from './statuses';

/** Header button that opens the form to create an application. */
export function AddApplication() {
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState('');

  return (
    <>
      <button
        type="button"
        className="btn btn-primary add-application"
        onClick={() => {
          setAdded('');
          setOpen(true);
        }}
      >
        Add application
      </button>
      <span className="visually-hidden" aria-live="polite">
        {added}
      </span>
      {open && (
        <ApplicationDialog
          onClose={() => setOpen(false)}
          onSaved={({ company, status }) =>
            setAdded(`Added ${company} to ${STATUS_LABEL[status]}.`)
          }
        />
      )}
    </>
  );
}
