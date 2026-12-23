import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Application } from '../api/applications';
import { anApplication, fakeApi } from '../test/api-mock';
import { renderWithQuery } from '../test/render';
import { Board } from './Board';

afterEach(() => {
  vi.unstubAllGlobals();
});

async function openDetails(overrides: Partial<Application> = {}) {
  const acme = anApplication({ company: 'Acme', position: 'Developer', ...overrides });
  const api = fakeApi([acme]);
  const user = userEvent.setup();
  renderWithQuery(<Board />);
  await user.click(await screen.findByRole('button', { name: /Acme/ }));
  const details = within(screen.getByRole('dialog', { name: 'Acme' }));
  return { api, user, details, url: `/api/applications/${acme.id}` };
}

describe('Edit application', () => {
  async function openEdit(overrides: Partial<Application> = {}) {
    const view = await openDetails(overrides);
    await view.user.click(view.details.getByRole('button', { name: 'Edit' }));
    const form = within(screen.getByRole('dialog', { name: 'Edit application' }));
    const text = (name: string) => form.getByRole('textbox', { name });
    const save = () => view.user.click(form.getByRole('button', { name: 'Save changes' }));
    const sent = () => {
      const call = view.api.fetch.mock.calls.find(
        ([url, init]) => url === view.url && (init as RequestInit)?.method === 'PATCH',
      );
      return JSON.parse(String((call?.[1] as RequestInit | undefined)?.body)) as unknown;
    };
    return { ...view, form, text, save, sent };
  }

  it('starts with the current values and without the status', async () => {
    const { form, text } = await openEdit({ jobUrl: 'https://acme.com/1' });

    expect(text('Company')).toHaveValue('Acme');
    expect(text('Position')).toHaveValue('Developer');
    expect(text('Job link')).toHaveValue('https://acme.com/1');
    expect(form.getByLabelText(/Date applied/)).toHaveValue('2026-12-01');
    expect(form.queryByRole('combobox', { name: 'Status' })).not.toBeInTheDocument();
    expect(form.getByRole('group')).not.toHaveAttribute('open');
  });

  it('opens "More details" when it holds data', async () => {
    const { form, text } = await openEdit({ notes: 'Uses Nest' });

    expect(form.getByRole('group')).toHaveAttribute('open');
    expect(text('Notes')).toHaveValue('Uses Nest');
  });

  it('sends only what changed and goes back to the updated details', async () => {
    const { user, details, text, save, sent } = await openEdit({
      jobUrl: 'https://acme.com/1',
      location: 'Bogotá',
      notes: 'Uses Nest',
    });
    await user.clear(text('Position'));
    await user.type(text('Position'), ' Senior Developer ');
    await user.clear(text('Location'));

    await save();

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Edit application' })).not.toBeInTheDocument(),
    );
    expect(sent()).toEqual({ position: 'Senior Developer', location: null });
    expect(await details.findByText('Senior Developer')).toBeInTheDocument();
    expect(details.queryByText('Bogotá')).not.toBeInTheDocument();
    expect(details.getByRole('button', { name: 'Edit' })).toHaveFocus();
  });

  it('sends nothing when nothing changed', async () => {
    const { api, url, save } = await openEdit();

    await save();

    expect(screen.queryByRole('dialog', { name: 'Edit application' })).not.toBeInTheDocument();
    expect(api.calls('PATCH', url)).toBe(0);
  });

  it('keeps the changes when saving fails', async () => {
    const { api, url, user, form, text, save } = await openEdit();
    await user.type(text('Company'), ' Inc');
    api.failNext('PATCH', url, 500);

    await save();

    const alert = await form.findByRole('alert');
    expect(alert).toHaveTextContent("Couldn't save the changes");
    expect(alert).toHaveTextContent('Server error');
    expect(text('Company')).toHaveValue('Acme Inc');
  });

  it('Escape closes only the form, asking first when something changed', async () => {
    const { user, form, text, details } = await openEdit();

    await user.type(text('Company'), ' Inc');
    await user.keyboard('{Escape}');
    expect(form.getByText('Discard your changes?')).toBeInTheDocument();

    await user.click(form.getByRole('button', { name: 'Discard' }));
    expect(screen.queryByRole('dialog', { name: 'Edit application' })).not.toBeInTheDocument();
    expect(details.getByRole('heading', { name: 'Acme' })).toBeInTheDocument();
  });
});

describe('Delete application', () => {
  it('asks first and does nothing on "Keep"', async () => {
    const { api, url, user, details } = await openDetails();

    await user.click(details.getByRole('button', { name: 'Delete' }));
    expect(
      details.getByText("Delete Acme and its history? This can't be undone."),
    ).toBeInTheDocument();
    expect(details.getByRole('button', { name: 'Keep' })).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(details.queryByRole('button', { name: 'Keep' })).not.toBeInTheDocument();
    expect(details.getByRole('button', { name: 'Delete' })).toHaveFocus();
    expect(api.calls('DELETE', url)).toBe(0);
  });

  it('removes the card, closes the details and says so', async () => {
    const { api, url, user, details } = await openDetails();
    await user.click(details.getByRole('button', { name: 'Delete' }));

    await user.click(details.getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: /Acme/ })).not.toBeInTheDocument();
    expect(screen.getByText('Deleted Acme.')).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveFocus();
    expect(api.calls('DELETE', url)).toBe(1);
  });

  it('keeps the card and shows the error when deleting fails', async () => {
    const { api, url, user, details } = await openDetails();
    api.failNext('DELETE', url, 'network');
    await user.click(details.getByRole('button', { name: 'Delete' }));

    await user.click(details.getByRole('button', { name: 'Delete' }));

    const alert = await details.findByRole('alert');
    expect(alert).toHaveTextContent("Couldn't delete the application");
    expect(alert).toHaveTextContent("Couldn't reach JobTrack. Try again.");
    expect(screen.getByRole('button', { name: /^Acme/ })).toBeInTheDocument();
  });

  it('does not delete twice, or close, while deleting', async () => {
    const { api, url, user, details } = await openDetails();
    const release = api.holdNext('DELETE', url);
    await user.click(details.getByRole('button', { name: 'Delete' }));
    await user.click(details.getByRole('button', { name: 'Delete' }));

    await user.click(await details.findByRole('button', { name: 'Deleting…' }));
    await user.keyboard('{Escape}');

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    release();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.calls('DELETE', url)).toBe(1);
  });
});
