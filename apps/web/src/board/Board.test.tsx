import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { anApplication, fakeApi } from '../test/api-mock';
import { renderWithQuery } from '../test/render';
import { Board } from './Board';

const column = (name: string) => screen.getByRole('region', { name: new RegExp(`^${name}\\b`) });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Board', () => {
  it('shows each application in the column of its status, with counts', async () => {
    fakeApi([
      anApplication({ company: 'Acme', status: 'APPLIED' }),
      anApplication({ company: 'Globex', status: 'APPLIED' }),
      anApplication({ company: 'Initech', status: 'SCREENING' }),
      anApplication({ company: 'Umbrella', status: 'REJECTED' }),
    ]);

    renderWithQuery(<Board />);

    await screen.findByText('Acme');
    const applied = column('Applied');
    expect(within(applied).getByText('Acme')).toBeInTheDocument();
    expect(within(applied).getByText('Globex')).toBeInTheDocument();
    expect(applied).toHaveAccessibleName('Applied 2');
    expect(within(column('Screening')).getByText('Initech')).toBeInTheDocument();
    expect(within(column('Closed')).getByText('Rejected · 1')).toBeInTheDocument();
  });

  it('shows the six active columns in pipeline order, then the Closed lane', async () => {
    fakeApi([]);

    renderWithQuery(<Board />);

    await screen.findByText('No offers yet.');
    expect(
      screen.getAllByRole('region').map((region) => region.getAttribute('aria-labelledby')),
    ).toEqual([
      'col-WISHLIST',
      'col-APPLIED',
      'col-SCREENING',
      'col-TECHNICAL_INTERVIEW',
      'col-FINAL_INTERVIEW',
      'col-OFFER',
      'closed-h',
    ]);
  });

  it('sends no request when a keyboard drag ends without a new column', async () => {
    const api = fakeApi([anApplication({ company: 'Acme', status: 'APPLIED' })]);
    const user = userEvent.setup();
    renderWithQuery(<Board />);
    (await screen.findByRole('button', { name: /Acme/ })).focus();

    await user.keyboard(' {ArrowRight} ');

    const patches = api.fetch.mock.calls.filter(([, init]) => init?.method === 'PATCH');
    expect(patches).toHaveLength(0);
    expect(within(column('Applied')).getByText('Acme')).toBeInTheDocument();
  });

  it('shows a loading state while the applications load', () => {
    const api = fakeApi([]);
    api.fetch.mockReturnValue(new Promise(() => {}));

    renderWithQuery(<Board />);

    expect(screen.getByText('Loading applications…')).toBeInTheDocument();
  });

  it('explains what belongs in an empty column', async () => {
    fakeApi([anApplication({ status: 'APPLIED' })]);

    renderWithQuery(<Board />);

    await screen.findByText('Acme');
    expect(within(column('Offer')).getByText('No offers yet.')).toBeInTheDocument();
  });

  it('shows an error when the applications cannot be loaded', async () => {
    const api = fakeApi([]);
    api.fetch.mockResolvedValue(new Response('{}', { status: 500, statusText: 'Server Error' }));

    renderWithQuery(<Board />);

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load applications");
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('labels the date "Added" on wishlist cards and "Applied" elsewhere', async () => {
    fakeApi([
      anApplication({ company: 'Acme', status: 'WISHLIST', appliedAt: '2026-11-20' }),
      anApplication({ company: 'Globex', status: 'OFFER', appliedAt: '2026-12-01' }),
    ]);

    renderWithQuery(<Board />);

    expect(await within(column('Wishlist')).findByText('Added Nov 20, 2026')).toBeInTheDocument();
    expect(within(column('Offer')).getByText('Applied Dec 1, 2026')).toBeInTheDocument();
  });

  describe('detail dialog', () => {
    it('opens with the status history in order and moves focus into it', async () => {
      const acme = anApplication({ company: 'Acme', status: 'SCREENING' });
      const api = fakeApi([acme]);
      api.setHistory(acme.id, [
        {
          id: 'h1',
          applicationId: acme.id,
          from: null,
          to: 'APPLIED',
          changedAt: '2026-12-01T10:00:00.000Z',
        },
        {
          id: 'h2',
          applicationId: acme.id,
          from: 'APPLIED',
          to: 'SCREENING',
          changedAt: '2026-12-05T10:00:00.000Z',
        },
      ]);
      const user = userEvent.setup();
      renderWithQuery(<Board />);

      await user.click(await screen.findByRole('button', { name: /Acme/ }));

      const dialog = screen.getByRole('dialog', { name: 'Acme' });
      expect(within(dialog).getByRole('button', { name: 'Close details' })).toHaveFocus();
      const items = await within(dialog).findAllByRole('listitem');
      expect(items.map((item) => item.textContent)).toEqual([
        'Created as AppliedDec 1, 2026',
        'Applied → ScreeningDec 5, 2026',
      ]);
    });

    it('opens with Enter on a focused card and stays open', async () => {
      fakeApi([anApplication({ company: 'Acme', status: 'APPLIED' })]);
      const user = userEvent.setup();
      renderWithQuery(<Board />);
      (await screen.findByRole('button', { name: /Acme/ })).focus();

      await user.keyboard('{Enter}');

      expect(screen.getByRole('dialog', { name: 'Acme' })).toBeInTheDocument();
    });

    it('keeps keyboard focus inside the dialog', async () => {
      fakeApi([anApplication({ company: 'Acme', status: 'OFFER' })]);
      const user = userEvent.setup();
      renderWithQuery(<Board />);
      await user.click(await screen.findByRole('button', { name: /Acme/ }));
      const dialog = screen.getByRole('dialog', { name: 'Acme' });

      for (let press = 0; press < 6; press++) await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
      await user.tab({ shift: true });
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    });

    it('closes with Escape and returns focus to the card', async () => {
      fakeApi([anApplication({ company: 'Acme' })]);
      const user = userEvent.setup();
      renderWithQuery(<Board />);
      const card = await screen.findByRole('button', { name: /Acme/ });

      await user.click(card);
      await user.keyboard('{Escape}');

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Acme/ })).toHaveFocus();
    });

    it('moves the application with "Move to" and sends the change to the API', async () => {
      const acme = anApplication({ company: 'Acme', status: 'APPLIED' });
      const api = fakeApi([acme]);
      const user = userEvent.setup();
      renderWithQuery(<Board />);

      await user.click(await screen.findByRole('button', { name: /Acme/ }));
      await user.click(screen.getByRole('button', { name: 'Move to Screening' }));

      expect(api.fetch).toHaveBeenCalledWith(
        `/api/applications/${acme.id}/status`,
        expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ status: 'SCREENING' }) }),
      );
      await user.keyboard('{Escape}');
      await waitFor(() =>
        expect(within(column('Screening')).getByText('Acme')).toBeInTheDocument(),
      );
      expect(within(column('Applied')).queryByText('Acme')).not.toBeInTheDocument();
    });

    it('shows the API message when a move is rejected and puts the card back', async () => {
      const acme = anApplication({ company: 'Acme', status: 'APPLIED' });
      const api = fakeApi([acme]);
      const message = 'Application 123 status changed while processing the request; try again';
      api.failNextStatusChange(409, { statusCode: 409, error: 'Conflict', message });
      const user = userEvent.setup();
      renderWithQuery(<Board />);

      await user.click(await screen.findByRole('button', { name: /Acme/ }));
      await user.click(screen.getByRole('button', { name: 'Move to Offer' }));
      await user.keyboard('{Escape}');

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent("Couldn't move Acme");
      expect(within(alert).getByText(message)).toBeInTheDocument();
      expect(within(column('Applied')).getByText('Acme')).toBeInTheDocument();
      expect(within(column('Offer')).queryByText('Acme')).not.toBeInTheDocument();
    });

    it('reports a rejected move even when another move was made meanwhile', async () => {
      const acme = anApplication({ company: 'Acme', status: 'APPLIED' });
      const globex = anApplication({ company: 'Globex', status: 'APPLIED' });
      const api = fakeApi([acme, globex]);
      const message = 'Cannot change status from APPLIED to OFFER. Allowed: SCREENING';
      api.failNextStatusChange(409, { statusCode: 409, error: 'Conflict', message });
      const release = api.holdNextStatusChange();
      const user = userEvent.setup();
      renderWithQuery(<Board />);

      await user.click(await screen.findByRole('button', { name: /Acme/ }));
      await user.click(screen.getByRole('button', { name: 'Move to Offer' }));
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('button', { name: /Globex/ }));
      await user.click(screen.getByRole('button', { name: 'Move to Screening' }));
      await user.keyboard('{Escape}');
      release();

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent("Couldn't move Acme");
      expect(within(alert).getByText(message)).toBeInTheDocument();
      await waitFor(() => expect(within(column('Applied')).getByText('Acme')).toBeInTheDocument());
      await waitFor(() =>
        expect(within(column('Screening')).getByText('Globex')).toBeInTheDocument(),
      );
    });

    it('keeps the board when a refresh after a move fails', async () => {
      const api = fakeApi([anApplication({ company: 'Acme', status: 'APPLIED' })]);
      const user = userEvent.setup();
      renderWithQuery(<Board />);
      await user.click(await screen.findByRole('button', { name: /Acme/ }));
      api.failNextList(500);

      await user.click(screen.getByRole('button', { name: 'Move to Screening' }));
      await user.keyboard('{Escape}');

      await waitFor(() =>
        expect(api.fetch.mock.calls.filter(([url]) => url === '/api/applications')).toHaveLength(2),
      );
      expect(screen.queryByText("Couldn't load applications")).not.toBeInTheDocument();
      expect(within(column('Screening')).getByText('Acme')).toBeInTheDocument();
    });

    it('offers no moves for an application in a final status', async () => {
      fakeApi([anApplication({ company: 'Umbrella', status: 'REJECTED' })]);
      const user = userEvent.setup();
      renderWithQuery(<Board />);

      await user.click(await screen.findByRole('button', { name: /Closed lane: Rejected/ }));
      await user.click(screen.getByRole('button', { name: /Umbrella/ }));

      const dialog = screen.getByRole('dialog', { name: 'Umbrella' });
      expect(within(dialog).queryByRole('button', { name: /^Move to/ })).not.toBeInTheDocument();
      expect(within(dialog).getByText('Rejected is a final status.')).toBeInTheDocument();
    });
  });
});
