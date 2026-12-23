import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  APPLICATION_SOURCES,
  APPLICATION_STATUSES,
  WORK_MODES,
  type Application,
} from '../api/applications';
import { errorText } from '../api/http';
import {
  MAX_LENGTH,
  emptyForm,
  hasDetails,
  toChanges,
  toFormValues,
  toNewApplication,
  validate,
  type FormErrors,
  type FormValues,
} from './application-form';
import { useSaveApplication } from './queries';
import { SOURCE_LABEL, STATUS_LABEL, WORK_MODE_LABEL } from './statuses';

const COPY = {
  add: {
    title: 'Add application',
    submit: 'Add application',
    busy: 'Adding…',
    error: "Couldn't add the application",
    discard: 'Discard this application?',
  },
  edit: {
    title: 'Edit application',
    submit: 'Save changes',
    busy: 'Saving…',
    error: "Couldn't save the changes",
    discard: 'Discard your changes?',
  },
} as const;

interface ApplicationDialogProps {
  /** The application to edit; without it the form creates a new one. */
  application?: Application;
  onClose: () => void;
  onSaved?: (application: Application) => void;
}

/**
 * Modal form. Every way out ends in the native `close()`, which gives focus back to
 * the button and fires `close`, where the parent removes the dialog.
 *
 * Editing leaves the status out: it only changes through a move, which the API checks
 * and records in the history.
 */
export function ApplicationDialog({ application, onClose, onSaved }: ApplicationDialogProps) {
  const copy = COPY[application ? 'edit' : 'add'];
  const [initial] = useState(() => (application ? toFormValues(application) : emptyForm()));
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<FormErrors>({});
  const [confirming, setConfirming] = useState(false);
  const save = useSaveApplication();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const beforeConfirm = useRef<Element | null>(null);
  const titleId = useId();

  const focusField = (name: string) =>
    formRef.current?.querySelector<HTMLElement>(`[name="${name}"]`)?.focus();

  useEffect(() => {
    if (dialogRef.current?.open) return;
    dialogRef.current?.showModal();
    focusField('company');
  }, []);

  const close = () => dialogRef.current?.close();

  const keepEditing = () => {
    setConfirming(false);
    if (beforeConfirm.current instanceof HTMLElement) beforeConfirm.current.focus();
  };

  const changed = Object.entries(initial).some(
    ([field, value]) => values[field as keyof FormValues] !== value,
  );

  const requestClose = () => {
    if (save.isPending) return;
    if (!changed) return close();
    if (confirming) return;
    beforeConfirm.current = document.activeElement;
    setConfirming(true);
  };

  // Browsers let a second Escape close a modal dialog without asking (no `cancel`
  // event), so the key is handled here and never reaches that default.
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    if (confirming) keepEditing();
    else requestClose();
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (save.isPending) return;
    const found = validate(values);
    setErrors(found);
    // Fields are declared in the order they appear on screen.
    const firstInvalid = Object.keys(values).find((field) => field in found);
    if (firstInvalid) {
      // A closed <details> cannot give focus to the fields inside it.
      if (firstInvalid === 'contactEmail' && detailsRef.current) detailsRef.current.open = true;
      focusField(firstInvalid);
      return;
    }
    if (application && !changed) return close();
    save.mutate(
      application
        ? { id: application.id, changes: toChanges(initial, values) }
        : { data: toNewApplication(values) },
      {
        onSuccess: (saved) => {
          onSaved?.(saved);
          close();
        },
      },
    );
  };

  const field = (name: keyof FormValues) => ({
    name,
    value: values[name],
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const { value } = event.target;
      setValues((current) => ({ ...current, [name]: value }));
      setErrors((current) => ({ ...current, [name]: undefined }));
    },
  });
  const textField = (name: keyof typeof MAX_LENGTH) => ({
    ...field(name),
    maxLength: MAX_LENGTH[name],
  });

  return (
    <dialog
      ref={dialogRef}
      className="dialog form-dialog"
      aria-labelledby={titleId}
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClose={onClose}
    >
      <header className="dialog-h">
        <h2 id={titleId}>{copy.title}</h2>
        <button type="button" className="icon-btn" aria-label="Close" onClick={requestClose}>
          ×
        </button>
      </header>
      <form ref={formRef} className="app-form" noValidate onSubmit={onSubmit}>
        {save.isError && (
          <div className="form-error" role="alert">
            <strong>{copy.error}</strong>
            <span>{errorText(save.error)}</span>
          </div>
        )}
        <div className="form-grid">
          <Field label="Company" required error={errors.company}>
            {(props) => <input {...props} {...textField('company')} autoComplete="off" />}
          </Field>
          <Field label="Position" required error={errors.position}>
            {(props) => <input {...props} {...textField('position')} autoComplete="off" />}
          </Field>
          {!application && (
            <Field label="Status">
              {(props) => (
                <select {...props} {...field('status')}>
                  {APPLICATION_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {STATUS_LABEL[status]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}
          <Field
            label={values.status === 'WISHLIST' ? 'Date added' : 'Date applied'}
            required
            error={errors.appliedAt}
          >
            {(props) => <input {...props} {...field('appliedAt')} type="date" />}
          </Field>
          <Field label="Job link" wide error={errors.jobUrl}>
            {(props) => (
              <input {...props} {...textField('jobUrl')} type="url" placeholder="https://" />
            )}
          </Field>
        </div>
        <details ref={detailsRef} open={hasDetails(initial)}>
          <summary>More details</summary>
          <div className="form-grid">
            <Field label="Location">
              {(props) => <input {...props} {...textField('location')} autoComplete="off" />}
            </Field>
            <Field label="Work mode">
              {(props) => (
                <select {...props} {...field('workMode')}>
                  <option value="">Not set</option>
                  {WORK_MODES.map((mode) => (
                    <option key={mode} value={mode}>
                      {WORK_MODE_LABEL[mode]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Salary range">
              {(props) => <input {...props} {...textField('salaryRange')} autoComplete="off" />}
            </Field>
            <Field label="Source">
              {(props) => (
                <select {...props} {...field('source')}>
                  <option value="">Not set</option>
                  {APPLICATION_SOURCES.map((source) => (
                    <option key={source} value={source}>
                      {SOURCE_LABEL[source]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Contact name">
              {(props) => <input {...props} {...textField('contactName')} autoComplete="off" />}
            </Field>
            <Field label="Contact email" error={errors.contactEmail}>
              {(props) => (
                <input {...props} {...textField('contactEmail')} type="email" autoComplete="off" />
              )}
            </Field>
            <Field label="Notes" wide>
              {(props) => <textarea {...props} {...textField('notes')} rows={4} />}
            </Field>
          </div>
        </details>
        {/* Keys: otherwise React would reuse the buttons and `autoFocus` would not run. */}
        {confirming ? (
          <div key="confirm" className="form-actions">
            <p>{copy.discard}</p>
            <button type="button" className="btn" autoFocus onClick={keepEditing}>
              Keep editing
            </button>
            <button type="button" className="btn btn-danger" onClick={close}>
              Discard
            </button>
          </div>
        ) : (
          <div key="actions" className="form-actions">
            <button type="button" className="btn" onClick={requestClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              aria-disabled={save.isPending ? true : undefined}
            >
              {save.isPending ? copy.busy : copy.submit}
            </button>
          </div>
        )}
      </form>
    </dialog>
  );
}

interface ControlProps {
  id: string;
  required?: boolean;
  'aria-invalid'?: true;
  'aria-describedby'?: string;
}

interface FieldProps {
  label: string;
  required?: boolean;
  /** Takes the full width of the form. */
  wide?: boolean;
  error?: string;
  children: (props: ControlProps) => ReactNode;
}

/** A labelled control with its error message. */
function Field({ label, required, wide, error, children }: FieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className={wide ? 'field is-wide' : 'field'}>
      <label htmlFor={id}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </label>
      {children({
        id,
        required,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': error ? errorId : undefined,
      })}
      {error && (
        <div className="field-error" id={errorId}>
          {error}
        </div>
      )}
    </div>
  );
}
