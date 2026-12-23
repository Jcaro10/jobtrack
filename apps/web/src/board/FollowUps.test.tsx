import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Application } from '../api/applications';
import { anApplication, fakeApi } from '../test/api-mock';
import { renderWithQuery } from '../test/render';
import { Board } from './Board';

beforeEach(() => {
  // Late evening on the 23rd for the user; already the 24th in UTC west of Greenwich.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 23, 30) });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function renderBoard(...applications: Partial<Application>[]) {
  const list = applications.map(anApplication);
  const api = fakeApi(list);
  const user = userEvent.setup();
  renderWithQuery(<Board />);
  await screen.findByRole('button', { name: new RegExp(`^${list[0].company}`) });
  return { api, user, list };
}

const strip = () => screen.getByRole('region', { name: /^Needs follow-up/ });

describe('Follow-ups', () => {
  it('lists what is due, longest overdue first, and leaves out the rest', async () => {
    await renderBoard(
      { company: 'Today', status: 'APPLIED', followUpAt: '2026-12-23' },
      { company: 'Tomorrow', followUpAt: '2026-12-24' },
      { company: 'Never', status: 'WISHLIST', followUpAt: null },
      { company: 'Late', status: 'SCREENING', followUpAt: '2026-12-20' },
      { company: 'Yesterday', followUpAt: '2026-12-22' },
    );

    expect(strip()).toHaveAccessibleName('Needs follow-up 3');
    const rows = within(strip()).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Late');
    expect(rows[0]).toHaveTextContent('Screening, 3 days overdue');
    expect(rows[1]).toHaveTextContent('Yesterday');
    expect(rows[1]).toHaveTextContent('Applied, 1 day overdue');
    expect(rows[2]).toHaveTextContent('Today');
    expect(rows[2]).toHaveTextContent('Applied, due today');
  });

  it('does not show when nothing is due', async () => {
    await renderBoard({ company: 'Tomorrow', followUpAt: '2026-12-24' });

    expect(screen.queryByRole('region', { name: /Needs follow-up/ })).not.toBeInTheDocument();
  });

  it('opens the details with "View"', async () => {
    const { user } = await renderBoard({ company: 'Acme', followUpAt: '2026-12-23' });

    await user.click(within(strip()).getByRole('button', { name: 'View Acme' }));

    const details = within(screen.getByRole('dialog', { name: 'Acme' }));
    expect(details.getByText('Dec 23, 2026')).toBeInTheDocument();
    expect(details.getByText('Follow up')).toBeInTheDocument();
  });

  it('postpones seven days from today, says so and keeps the focus on the board', async () => {
    const { api, user, list } = await renderBoard({ company: 'Acme', followUpAt: '2026-12-10' });

    await user.click(
      within(strip()).getByRole('button', { name: 'Remind me in 7 days about Acme' }),
    );

    await waitFor(() =>
      expect(screen.queryByRole('region', { name: /Needs follow-up/ })).not.toBeInTheDocument(),
    );
    const url = `/api/applications/${list[0].id}`;
    expect(api.fetch).toHaveBeenCalledWith(
      url,
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ followUpAt: '2026-12-30' }),
      }),
    );
    expect(screen.getByText('You will see Acme again on Dec 30, 2026.')).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('keeps the reminder and shows the error when postponing fails', async () => {
    const { api, user, list } = await renderBoard({ company: 'Acme', followUpAt: '2026-12-23' });
    api.failNext('PATCH', `/api/applications/${list[0].id}`, 'network');

    await user.click(within(strip()).getByRole('button', { name: /^Remind me/ }));

    expect(await within(strip()).findByRole('alert')).toHaveTextContent(
      "Couldn't reach JobTrack. Try again.",
    );
    expect(within(strip()).getByText('Acme')).toBeInTheDocument();
  });

  it('leaves the strip at once when the application is moved', async () => {
    const { api, user } = await renderBoard({
      company: 'Acme',
      status: 'APPLIED',
      followUpAt: '2026-12-23',
    });
    const release = api.holdNextStatusChange();
    await user.click(within(strip()).getByRole('button', { name: 'View Acme' }));

    await user.click(screen.getByRole('button', { name: 'Move to Rejected' }));

    await waitFor(() =>
      expect(screen.queryByRole('region', { name: /Needs follow-up/ })).not.toBeInTheDocument(),
    );
    release();
  });
});
