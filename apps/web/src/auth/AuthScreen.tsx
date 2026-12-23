import { useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { login, register, type User } from '../api/auth';
import { ApiError } from '../api/http';
import { Logo } from './Logo';
import { PitchPreview } from './PitchPreview';

type Mode = 'login' | 'register';

interface FieldErrors {
  email?: string;
  password?: string;
}

interface ServerError {
  title: string;
  body?: string;
}

const COPY = {
  login: {
    title: 'Log in',
    lead: 'Pick up your job search where you left it.',
    submit: 'Log in',
    busy: 'Logging in…',
  },
  register: {
    title: 'Create your account',
    lead: 'Track every application from wishlist to offer.',
    submit: 'Create account',
    busy: 'Creating account…',
  },
} as const;

/** What to do next, for the API errors a person can act on. The title is the API message. */
const ERROR_BODY: Record<string, string> = {
  'Invalid email or password': 'Check both and try again.',
  'Email already registered': 'Log in instead, or use another email.',
};

/** The API (IsEmail) needs a top-level domain of at least two letters. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;
const EMAIL_ERROR = 'Enter an email like name@example.com';
const PASSWORD_HINT = 'At least 8 characters. A short sentence is easy to remember.';

function validate(mode: Mode, email: string, password: string): FieldErrors {
  const emailError = EMAIL_PATTERN.test(email) ? undefined : EMAIL_ERROR;
  if (mode === 'login') {
    return {
      email: email ? emailError : 'Enter your email',
      password: password ? undefined : 'Enter your password',
    };
  }
  return {
    email: emailError,
    password: password.length >= 8 ? undefined : 'Use at least 8 characters',
  };
}

interface Props {
  /** Shows the "Your session expired" notice (the session ended while in use). */
  expired: boolean;
  onSignedIn: (user: User) => void;
}

/** Log in / Create account. Visual spec: design/auth/02-split-pitch.html. */
export function AuthScreen({ expired, onSignedIn }: Props) {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<ServerError | null>(null);
  const [showExpired, setShowExpired] = useState(expired);
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const copy = COPY[mode];

  const switchMode = (next: Mode) => (event: MouseEvent) => {
    event.preventDefault();
    if (busy.current) return;
    setMode(next);
    setErrors({});
    setServerError(null);
    setShowExpired(false);
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy.current) return;
    const trimmed = email.trim();
    const found = validate(mode, trimmed, password);
    setErrors(found);
    setServerError(null);
    if (found.email || found.password) {
      (found.email ? emailRef : passwordRef).current?.focus();
      return;
    }
    busy.current = true;
    setSubmitting(true);
    try {
      const credentials = { email: trimmed, password };
      const user = await (mode === 'login' ? login(credentials) : register(credentials));
      onSignedIn(user);
    } catch (error) {
      const title =
        error instanceof ApiError ? error.message : "Couldn't reach JobTrack. Try again.";
      setServerError({ title, body: ERROR_BODY[title] });
      setShowExpired(false);
      busy.current = false;
      setSubmitting(false);
    }
  };

  const emailDescription = errors.email ? 'email-error' : undefined;
  const passwordDescription =
    [
      mode === 'register' && !errors.password && 'password-hint',
      errors.password && 'password-error',
    ]
      .filter(Boolean)
      .join(' ') || undefined;

  return (
    <div className="auth">
      <main className="auth-main">
        <section className="auth-form" aria-labelledby="auth-title">
          <div className="auth-brand">
            <Logo />
            JobTrack
          </div>
          <h1 id="auth-title">{copy.title}</h1>
          <p className="auth-lead">{copy.lead}</p>

          {showExpired && (
            <div className="auth-notice" role="status">
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.5" />
                <path
                  d="M8 4v4l3 2"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
              <div>
                <strong>Your session expired</strong>
                Log in again to get back to your board. Nothing you saved was lost.
              </div>
            </div>
          )}

          {serverError && (
            <div className="auth-notice is-error" role="alert">
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.5" />
                <path
                  d="M8 4.5v4M8 11v.5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
              <div>
                <strong>{serverError.title}</strong>
                {serverError.body && <span>{serverError.body}</span>}
              </div>
            </div>
          )}

          <form className="auth-fields" noValidate onSubmit={(event) => void onSubmit(event)}>
            <div>
              <label htmlFor="email">Email</label>
              <input
                ref={emailRef}
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setErrors((current) => ({ ...current, email: undefined }));
                }}
                aria-invalid={errors.email ? true : undefined}
                aria-describedby={emailDescription}
              />
              {errors.email && (
                <div className="auth-field-error" id="email-error">
                  {errors.email}
                </div>
              )}
            </div>
            <div>
              <label htmlFor="password">Password</label>
              <div className="auth-password">
                <input
                  ref={passwordRef}
                  id="password"
                  name="password"
                  type={revealed ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setErrors((current) => ({ ...current, password: undefined }));
                  }}
                  aria-invalid={errors.password ? true : undefined}
                  aria-describedby={passwordDescription}
                />
                <button
                  type="button"
                  className="auth-reveal"
                  aria-pressed={revealed}
                  aria-controls="password"
                  onClick={() => setRevealed((on) => !on)}
                >
                  {revealed ? 'Hide' : 'Show'}
                </button>
              </div>
              {mode === 'register' && !errors.password && (
                <span className="auth-hint" id="password-hint">
                  {PASSWORD_HINT}
                </span>
              )}
              {errors.password && (
                <div className="auth-field-error" id="password-error">
                  {errors.password}
                </div>
              )}
            </div>
            <button
              className="auth-submit"
              type="submit"
              aria-disabled={submitting ? true : undefined}
            >
              {submitting && <span className="auth-spinner" aria-hidden="true" />}
              <span>{submitting ? copy.busy : copy.submit}</span>
            </button>
          </form>

          {mode === 'login' ? (
            <p className="auth-switch">
              New to JobTrack?{' '}
              <a href="#register" onClick={switchMode('register')}>
                Create an account
              </a>
            </p>
          ) : (
            <p className="auth-switch">
              Already have an account?{' '}
              <a href="#login" onClick={switchMode('login')}>
                Log in
              </a>
            </p>
          )}
          <p className="auth-privacy">
            You stay signed in on this device for 7 days unless you log out.
          </p>
        </section>
      </main>
      <PitchPreview />
    </div>
  );
}
