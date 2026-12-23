import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { fetchMe, logout, refreshSession, type User } from './api/auth';
import { ApiError, onSessionExpired } from './api/http';
import { AuthScreen } from './auth/AuthScreen';
import { Logo } from './auth/Logo';
import { AddApplication } from './board/AddApplication';
import { Board } from './board/Board';
import { InsightsView } from './insights/InsightsView';

type Session =
  | { status: 'loading' }
  | { status: 'signedIn'; user: User }
  | { status: 'signedOut'; expired: boolean };

/** The current user from the access cookie, or after one refresh; `null` when signed out. */
async function restoreSession(): Promise<User | null> {
  try {
    return await fetchMe();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return refreshSession();
    return null;
  }
}

function subscribeToHash(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

function App() {
  // Two views do not need a router: the address keeps the current one on reload and Back.
  const showInsights =
    useSyncExternalStore(subscribeToHash, () => window.location.hash) === '#insights';
  const queryClient = useQueryClient();
  const [session, setSessionState] = useState<Session>({ status: 'loading' });
  const current = useRef<Session>(session);
  const loggingOut = useRef(false);

  const setSession = useCallback((next: Session) => {
    current.current = next;
    setSessionState(next);
  }, []);

  useEffect(() => {
    let active = true;
    void restoreSession().then((user) => {
      if (!active) return;
      setSession(user ? { status: 'signedIn', user } : { status: 'signedOut', expired: false });
    });
    return () => {
      active = false;
    };
  }, [setSession]);

  useEffect(
    () =>
      onSessionExpired(() => {
        // Late answers after a logout must not turn into a "session expired" notice.
        if (current.current.status !== 'signedIn') return;
        queryClient.clear();
        setSession({ status: 'signedOut', expired: true });
      }),
    [queryClient, setSession],
  );

  const logOut = async () => {
    if (loggingOut.current) return;
    loggingOut.current = true;
    try {
      await logout();
    } catch {
      // Log out locally anyway: the cookies expire on their own.
    } finally {
      loggingOut.current = false;
      queryClient.clear();
      setSession({ status: 'signedOut', expired: false });
    }
  };

  if (session.status === 'loading') {
    return (
      <main className="splash">
        <h1>
          <Logo />
          JobTrack
        </h1>
        <p role="status">Loading…</p>
      </main>
    );
  }

  if (session.status === 'signedOut') {
    return (
      <AuthScreen
        expired={session.expired}
        onSignedIn={(user) => setSession({ status: 'signedIn', user })}
      />
    );
  }

  return (
    <div className="page">
      <header className="top">
        <div className="top-title">
          <h1>JobTrack</h1>
          <p>Track your job applications from first contact to offer.</p>
        </div>
        <nav className="views" aria-label="Views">
          <a href="#" aria-current={showInsights ? undefined : 'page'}>
            Board
          </a>
          <a href="#insights" aria-current={showInsights ? 'page' : undefined}>
            Insights
          </a>
        </nav>
        <div className="account">
          <AddApplication />
          <span className="who">
            <span className="visually-hidden">Signed in as </span>
            {session.user.email}
          </span>
          <button type="button" className="logout" onClick={() => void logOut()}>
            Log out
          </button>
        </div>
      </header>
      {showInsights ? <InsightsView /> : <Board />}
    </div>
  );
}

export default App;
