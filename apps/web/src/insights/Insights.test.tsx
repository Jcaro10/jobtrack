import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Insights } from '../api/insights';
import App from '../App';
import { fakeApi, NO_INSIGHTS } from '../test/api-mock';
import { renderWithQuery } from '../test/render';

const INSIGHTS: Insights = {
  sent: 20,
  replied: 8,
  interviewed: 5,
  offered: 1,
  stages: [
    { status: 'APPLIED', finished: 8, medianDays: 9 },
    { status: 'SCREENING', finished: 1, medianDays: 1 },
    { status: 'TECHNICAL_INTERVIEW', finished: 2, medianDays: 0 },
    { status: 'FINAL_INTERVIEW', finished: 0, medianDays: null },
    { status: 'OFFER', finished: 0, medianDays: null },
  ],
  sources: [
    { source: 'LINKEDIN', sent: 16, replied: 5 },
    { source: null, sent: 4, replied: 3 },
  ],
};

beforeEach(() => {
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const tab = (name: string) => screen.findByRole('link', { name });
const rows = (name: string) =>
  within(screen.getByRole('region', { name }))
    .getAllByRole('listitem')
    .map((row) => row.textContent);

describe('Insights', () => {
  it('opens from its tab and goes back to the board', async () => {
    fakeApi([]);
    const user = userEvent.setup();
    renderWithQuery(<App />);
    expect(await tab('Board')).toHaveAttribute('aria-current', 'page');

    await user.click(await tab('Insights'));

    expect(await screen.findByRole('main', { name: 'Insights' })).toBeInTheDocument();
    expect(window.location.hash).toBe('#insights');
    expect(await tab('Insights')).toHaveAttribute('aria-current', 'page');
    expect(await tab('Board')).not.toHaveAttribute('aria-current');
    expect(screen.queryByRole('region', { name: /^Applied\b/ })).not.toBeInTheDocument();

    await user.click(await tab('Board'));

    expect(await screen.findByRole('region', { name: /^Applied\b/ })).toBeInTheDocument();
  });

  it('shows how far applications got, how long stages take and which sources get replies', async () => {
    window.history.replaceState(null, '', '#insights'); // as after a reload
    fakeApi([]).setInsights(INSIGHTS);
    renderWithQuery(<App />);

    expect(await screen.findByText('20 applications sent')).toBeInTheDocument();
    expect(rows('How far they got')).toEqual([
      'Got a reply40%8 of 20',
      'Reached an interview25%5 of 20',
      'Got an offer5%1 of 20',
    ]);
    expect(rows('Typical time in each stage')).toEqual([
      'Applied9 daysfrom 8 applications',
      'Screening1 dayfrom 1 application',
      'Technical interviewSame dayfrom 2 applications',
      'Final interviewNot enough data yet',
      'OfferNot enough data yet',
    ]);
    expect(rows('Replies by source')).toEqual(['LinkedIn31%5 of 16', 'No source75%3 of 4']);
  });

  it('says what is missing when nothing was sent', async () => {
    window.history.replaceState(null, '', '#insights');
    fakeApi([]);
    renderWithQuery(<App />);

    expect(await screen.findByText('Not enough data yet')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'How far they got' })).not.toBeInTheDocument();
  });

  it('shows the error and tries again', async () => {
    window.history.replaceState(null, '', '#insights');
    const api = fakeApi([]);
    api.setInsights(INSIGHTS);
    api.failNext('GET', '/api/insights', 'network');
    const user = userEvent.setup();
    renderWithQuery(<App />);

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load insights");
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('20 applications sent')).toBeInTheDocument();
  });

  it('updates when an application is added from the header', async () => {
    window.history.replaceState(null, '', '#insights');
    const api = fakeApi([]);
    api.setInsights({ ...NO_INSIGHTS, sent: 1 });
    const user = userEvent.setup();
    renderWithQuery(<App />);
    expect(await screen.findByText('1 application sent')).toBeInTheDocument();
    api.setInsights({ ...NO_INSIGHTS, sent: 2 });

    await user.click(screen.getByRole('button', { name: 'Add application' }));
    const form = within(screen.getByRole('dialog'));
    await user.type(form.getByLabelText(/^Company/), 'Acme');
    await user.type(form.getByLabelText(/^Position/), 'Dev');
    await user.click(form.getByRole('button', { name: 'Add application' }));

    await waitFor(() => expect(screen.getByText('2 applications sent')).toBeInTheDocument());
  });
});
