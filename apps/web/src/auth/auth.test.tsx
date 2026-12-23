import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { ACCOUNT, anApplication, fakeApi } from '../test/api-mock';
import { renderWithQuery } from '../test/render';

afterEach(() => {
  vi.unstubAllGlobals();
});

const loginHeading = () => screen.findByRole('heading', { level: 1, name: 'Log in' });
const emailField = () => screen.getByLabelText('Email');
const passwordField = () => screen.getByLabelText('Password');
const submit = (name: string | RegExp) => screen.getByRole('button', { name });

async function renderSignedOut() {
  const api = fakeApi([anApplication({ company: 'Acme', status: 'APPLIED' })]);
  api.setSession({ access: false, refresh: 'invalid' });
  const user = userEvent.setup();
  const view = renderWithQuery(<App />);
  await loginHeading();
  return { api, user, ...view };
}

describe('session bootstrap', () => {
  it('shows the board with the account email when the session is valid', async () => {
    const api = fakeApi([anApplication({ company: 'Acme', status: 'APPLIED' })]);

    renderWithQuery(<App />);

    expect(await screen.findByText('Acme')).toBeInTheDocument();
    expect(screen.getByText(ACCOUNT.email)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument();
    expect(api.calls('GET', '/api/auth/me')).toBe(1);
    expect(api.calls('POST', '/api/auth/refresh')).toBe(0);
  });

  it('shows a loading state, not the login form, while checking the session', async () => {
    const api = fakeApi([]);
    const release = api.holdNext('GET', '/api/auth/me');

    renderWithQuery(<App />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    expect(screen.queryByRole('heading', { name: 'Log in' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
    release();
    expect(await screen.findByRole('button', { name: 'Log out' })).toBeInTheDocument();
  });

  it('refreshes once when the access cookie expired and then shows the board', async () => {
    const api = fakeApi([anApplication({ company: 'Acme', status: 'APPLIED' })]);
    api.setSession({ access: false, refresh: 'ok' });

    renderWithQuery(<App />);

    expect(await screen.findByText('Acme')).toBeInTheDocument();
    expect(screen.getByText(ACCOUNT.email)).toBeInTheDocument();
    expect(api.calls('POST', '/api/auth/refresh')).toBe(1);
  });

  it('shows the login screen without any notice when the refresh fails', async () => {
    const { api } = await renderSignedOut();

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(api.calls('POST', '/api/auth/refresh')).toBe(1);
    expect(api.calls('GET', '/api/applications')).toBe(0);
  });
});

describe('auth screen', () => {
  it('puts the form first and shows a static, hidden preview of the board', async () => {
    await renderSignedOut();

    const form = emailField().closest('form')!;
    const preview = screen.getByText('Mercado Libre');
    expect(form.compareDocumentPosition(preview) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (const company of ['Mercado Libre', 'Globant', 'Rappi', 'Ualá']) {
      expect(screen.getByText(company).closest('[aria-hidden="true"]')).not.toBeNull();
    }
    expect(
      screen.getByText('See every application in one place, from wishlist to offer.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Move a card and JobTrack keeps the date of every step.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Your applications are private to your account.')).toBeInTheDocument();
    expect(screen.getByText('Pick up your job search where you left it.')).toBeInTheDocument();
  });

  it('logs in and shows the board', async () => {
    const { api, user } = await renderSignedOut();
    expect(emailField()).toHaveAttribute('autocomplete', 'email');
    expect(passwordField()).toHaveAttribute('autocomplete', 'current-password');

    await user.type(emailField(), ACCOUNT.email);
    await user.type(passwordField(), ACCOUNT.password);
    await user.click(submit('Log in'));

    expect(await screen.findByText('Acme')).toBeInTheDocument();
    expect(screen.getByText(ACCOUNT.email)).toBeInTheDocument();
    expect(api.fetch).toHaveBeenCalledWith(
      '/api/auth/login',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ email: ACCOUNT.email, password: ACCOUNT.password }),
      }),
    );
  });

  it('shows "Logging in…" while waiting and does not send the form twice', async () => {
    const { api, user } = await renderSignedOut();
    const release = api.holdNext('POST', '/api/auth/login');

    await user.type(emailField(), ACCOUNT.email);
    await user.type(passwordField(), ACCOUNT.password);
    await user.click(submit('Log in'));

    const busy = await screen.findByRole('button', { name: 'Logging in…' });
    expect(busy).toHaveAttribute('aria-disabled', 'true');
    await user.click(busy);
    expect(api.calls('POST', '/api/auth/login')).toBe(1);
    release();
    expect(await screen.findByText('Acme')).toBeInTheDocument();
    expect(api.calls('POST', '/api/auth/login')).toBe(1);
  });

  it('shows the API message verbatim for a wrong password and keeps the email', async () => {
    const { user } = await renderSignedOut();

    await user.type(emailField(), ACCOUNT.email);
    await user.type(passwordField(), 'wrong password');
    await user.click(submit('Log in'));

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('Invalid email or password')).toBeInTheDocument();
    expect(alert).toHaveTextContent('Check both and try again.');
    expect(emailField()).toHaveValue(ACCOUNT.email);
    expect(submit('Log in')).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('requires both login fields without calling the API', async () => {
    const { api, user } = await renderSignedOut();

    await user.click(submit('Log in'));

    expect(emailField()).toHaveAttribute('aria-invalid', 'true');
    expect(passwordField()).toHaveAttribute('aria-invalid', 'true');
    expect(api.calls('POST', '/api/auth/login')).toBe(0);
  });

  it('rejects a login email the API would refuse without calling it', async () => {
    const { api, user } = await renderSignedOut();

    await user.type(emailField(), 'ana@gmail.c');
    await user.type(passwordField(), ACCOUNT.password);
    await user.click(submit('Log in'));

    expect(emailField()).toHaveAccessibleDescription('Enter an email like name@example.com');
    expect(api.calls('POST', '/api/auth/login')).toBe(0);
  });

  it('shows and hides the password with a pressed toggle', async () => {
    const { user } = await renderSignedOut();
    const toggle = screen.getByRole('button', { name: 'Show' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(passwordField()).toHaveAttribute('type', 'password');

    await user.click(toggle);

    expect(screen.getByRole('button', { name: 'Hide' })).toHaveAttribute('aria-pressed', 'true');
    expect(passwordField()).toHaveAttribute('type', 'text');
  });

  describe('create account', () => {
    async function renderRegister() {
      const view = await renderSignedOut();
      await view.user.click(screen.getByRole('link', { name: 'Create an account' }));
      await screen.findByRole('heading', { level: 1, name: 'Create your account' });
      return view;
    }

    it('switches mode with its copy, hint and autocomplete', async () => {
      const { user } = await renderRegister();

      expect(
        screen.getByText('Track every application from wishlist to offer.'),
      ).toBeInTheDocument();
      expect(
        screen.getByText('At least 8 characters. A short sentence is easy to remember.'),
      ).toBeInTheDocument();
      expect(passwordField()).toHaveAttribute('autocomplete', 'new-password');
      expect(submit('Create account')).toBeInTheDocument();

      await user.click(screen.getByRole('link', { name: 'Log in' }));
      expect(await loginHeading()).toBeInTheDocument();
      expect(passwordField()).toHaveAttribute('autocomplete', 'current-password');
    });

    it('shows both field errors and does not call the API', async () => {
      const { api, user } = await renderRegister();

      await user.type(emailField(), 'ana.perez@');
      await user.type(passwordField(), 'ana123');
      await user.click(submit('Create account'));

      expect(screen.getByText('Enter an email like name@example.com')).toBeInTheDocument();
      expect(screen.getByText('Use at least 8 characters')).toBeInTheDocument();
      expect(emailField()).toHaveAttribute('aria-invalid', 'true');
      expect(passwordField()).toHaveAttribute('aria-invalid', 'true');
      expect(emailField()).toHaveAccessibleDescription('Enter an email like name@example.com');
      expect(api.calls('POST', '/api/auth/register')).toBe(0);
    });

    it('rejects an email with a one-letter top-level domain, like the API does', async () => {
      const { api, user } = await renderRegister();

      await user.type(emailField(), 'ana@gmail.c');
      await user.type(passwordField(), 'a long enough password');
      await user.click(submit('Create account'));

      expect(emailField()).toHaveAccessibleDescription('Enter an email like name@example.com');
      expect(api.calls('POST', '/api/auth/register')).toBe(0);
    });

    it('shows "Email already registered" verbatim and keeps the email', async () => {
      const { user } = await renderRegister();

      await user.type(emailField(), ACCOUNT.email);
      await user.type(passwordField(), 'another long password');
      await user.click(submit('Create account'));

      const alert = await screen.findByRole('alert');
      expect(within(alert).getByText('Email already registered')).toBeInTheDocument();
      expect(alert).toHaveTextContent('Log in instead, or use another email.');
      expect(emailField()).toHaveValue(ACCOUNT.email);
    });

    it('creates the account and shows the board', async () => {
      const { api, user } = await renderRegister();
      const release = api.holdNext('POST', '/api/auth/register');

      await user.type(emailField(), 'new.user@example.com');
      await user.type(passwordField(), 'a long enough password');
      await user.click(submit('Create account'));

      expect(await screen.findByRole('button', { name: 'Creating account…' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      release();
      expect(await screen.findByText('new.user@example.com')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument();
    });
  });
});

describe('signed in', () => {
  it('logs out: calls the API, clears the cache and shows the login screen', async () => {
    const api = fakeApi([anApplication({ company: 'Acme', status: 'APPLIED' })]);
    const user = userEvent.setup();
    const { client } = renderWithQuery(<App />);
    await screen.findByText('Acme');

    await user.click(screen.getByRole('button', { name: 'Log out' }));

    expect(await loginHeading()).toBeInTheDocument();
    expect(api.calls('POST', '/api/auth/logout')).toBe(1);
    expect(client.getQueryCache().getAll()).toHaveLength(0);
    expect(screen.queryByText('Acme')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('logs out locally even when the logout call fails', async () => {
    const api = fakeApi([anApplication({ company: 'Acme', status: 'APPLIED' })]);
    api.failNext('POST', '/api/auth/logout', 'network');
    const user = userEvent.setup();
    const { client } = renderWithQuery(<App />);
    await screen.findByText('Acme');

    await user.click(screen.getByRole('button', { name: 'Log out' }));

    expect(await loginHeading()).toBeInTheDocument();
    expect(client.getQueryCache().getAll()).toHaveLength(0);
  });

  it('shows "Your session expired" when a request fails and the refresh fails too', async () => {
    const api = fakeApi([anApplication({ company: 'Acme', status: 'APPLIED' })]);
    const user = userEvent.setup();
    const { client } = renderWithQuery(<App />);
    await user.click(await screen.findByRole('button', { name: /Acme/ }));
    api.setSession({ access: false, refresh: 'invalid' });

    await user.click(screen.getByRole('button', { name: 'Move to Screening' }));

    expect(await loginHeading()).toBeInTheDocument();
    const notice = screen.getByRole('status');
    expect(notice).toHaveTextContent('Your session expired');
    expect(notice).toHaveTextContent(
      'Log in again to get back to your board. Nothing you saved was lost.',
    );
    expect(api.calls('POST', '/api/auth/refresh')).toBe(1);
    expect(client.getQueryCache().getAll()).toHaveLength(0);
  });

  it('refreshes once and retries when the access cookie expires during use', async () => {
    const acme = anApplication({ company: 'Acme', status: 'APPLIED' });
    const api = fakeApi([acme]);
    const user = userEvent.setup();
    renderWithQuery(<App />);
    await user.click(await screen.findByRole('button', { name: /Acme/ }));
    api.setSession({ access: false, refresh: 'ok' });

    await user.click(screen.getByRole('button', { name: 'Move to Screening' }));
    await user.keyboard('{Escape}');

    await waitFor(() => expect(api.calls('PATCH', `/api/applications/${acme.id}/status`)).toBe(2));
    expect(api.calls('POST', '/api/auth/refresh')).toBe(1);
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('does not loop when the retried request still answers 401', async () => {
    const acme = anApplication({ company: 'Acme', status: 'APPLIED' });
    const api = fakeApi([acme]);
    const user = userEvent.setup();
    renderWithQuery(<App />);
    await user.click(await screen.findByRole('button', { name: /Acme/ }));
    api.setSession({ access: false, refresh: 'stale' });

    await user.click(screen.getByRole('button', { name: 'Move to Screening' }));

    expect(await loginHeading()).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(api.calls('POST', '/api/auth/refresh')).toBe(1);
    expect(api.calls('PATCH', `/api/applications/${acme.id}/status`)).toBe(2);
    expect(screen.getByRole('status')).toHaveTextContent('Your session expired');
  });
});
