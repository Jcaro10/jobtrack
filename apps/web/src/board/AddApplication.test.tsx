import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { fakeApi } from '../test/api-mock';
import { renderWithQuery } from '../test/render';

const URL = '/api/applications';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const openButton = () => screen.getByRole('button', { name: 'Add application' });
const column = (name: string) => screen.getByRole('region', { name: new RegExp(`^${name}\\b`) });

async function openForm() {
  const api = fakeApi([]);
  const user = userEvent.setup();
  renderWithQuery(<App />);
  await user.click(await screen.findByRole('button', { name: 'Add application' }));
  const dialog = screen.getByRole('dialog', { name: 'Add application' });
  const form = within(dialog);
  const text = (name: string) => form.getByRole('textbox', { name });
  const save = () => user.click(form.getByRole('button', { name: 'Add application' }));
  const sent = () => {
    const call = api.fetch.mock.calls.find(
      ([url, init]) => url === URL && (init as RequestInit)?.method === 'POST',
    );
    return JSON.parse(String((call?.[1] as RequestInit | undefined)?.body)) as unknown;
  };
  return { api, user, form, text, save, sent };
}

describe('Add application', () => {
  it('starts in Wishlist with the local date and focus on the company', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 23, 30) });
    const { form, text } = await openForm();

    expect(text('Company')).toHaveFocus();
    expect(form.getByRole('combobox', { name: 'Status' })).toHaveValue('WISHLIST');
    expect(form.getByLabelText(/Date added/)).toHaveValue('2026-12-23');
  });

  it('names the date after the status', async () => {
    const { user, form } = await openForm();

    await user.selectOptions(form.getByRole('combobox', { name: 'Status' }), 'Applied');

    expect(form.getByLabelText(/Date applied/)).toBeInTheDocument();
  });

  it('creates the application, closes and shows the card in its column', async () => {
    const { api, user, form, text, save, sent } = await openForm();
    await user.type(text('Company'), '  Globant ');
    await user.type(text('Position'), 'React Developer');
    await user.selectOptions(form.getByRole('combobox', { name: 'Status' }), 'Applied');
    fireEvent.change(form.getByLabelText(/Date applied/), { target: { value: '2026-12-20' } });

    await save();

    expect(await within(column('Applied')).findByText('Globant')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(openButton()).toHaveFocus();
    expect(screen.getByText('Added Globant to Applied.')).toBeInTheDocument();
    // Empty optional fields are left out; text is trimmed.
    expect(sent()).toEqual({
      company: 'Globant',
      position: 'React Developer',
      status: 'APPLIED',
      appliedAt: '2026-12-20',
    });
    expect(api.calls('POST', URL)).toBe(1);
  });

  it('sends every optional field that was filled in', async () => {
    const { api, user, form, text, save, sent } = await openForm();
    await user.type(text('Company'), 'Acme');
    await user.type(text('Position'), 'Developer');
    await user.type(text('Job link'), 'https://acme.com/jobs/1');
    await user.click(form.getByText('More details'));
    await user.type(text('Location'), 'Bogotá');
    await user.selectOptions(form.getByRole('combobox', { name: 'Work mode' }), 'Remote');
    await user.type(text('Salary range'), '2000-3000 USD');
    await user.selectOptions(form.getByRole('combobox', { name: 'Source' }), 'LinkedIn');
    await user.type(text('Contact name'), 'Ana');
    await user.type(text('Contact email'), 'ana@acme.com');
    await user.type(text('Notes'), 'Uses Nest');

    await save();

    await waitFor(() => expect(api.calls('POST', URL)).toBe(1));
    expect(sent()).toMatchObject({
      status: 'WISHLIST',
      jobUrl: 'https://acme.com/jobs/1',
      location: 'Bogotá',
      workMode: 'REMOTE',
      salaryRange: '2000-3000 USD',
      source: 'LINKEDIN',
      contactName: 'Ana',
      contactEmail: 'ana@acme.com',
      notes: 'Uses Nest',
    });
  });

  it('asks for the required fields and focuses the first one', async () => {
    const { api, user, form, text, save } = await openForm();
    await user.type(text('Company'), '   ');
    fireEvent.change(form.getByLabelText(/Date added/), { target: { value: '' } });

    await save();

    expect(text('Company')).toHaveAccessibleDescription('Enter the company');
    expect(text('Company')).toHaveFocus();
    expect(text('Position')).toHaveAccessibleDescription('Enter the position');
    expect(form.getByLabelText(/Date added/)).toHaveAccessibleDescription('Enter a date');
    expect(api.calls('POST', URL)).toBe(0);

    await user.type(text('Company'), 'Acme');
    expect(text('Company')).not.toHaveAttribute('aria-invalid');
  });

  it.each(['acme.com/jobs', 'ftp://acme.com', 'https://acme', 'javascript:alert(1)'])(
    'rejects the job link %s',
    async (link) => {
      const { api, user, text, save } = await openForm();
      await user.type(text('Company'), 'Acme');
      await user.type(text('Position'), 'Developer');
      await user.type(text('Job link'), link);

      await save();

      expect(text('Job link')).toHaveAccessibleDescription(
        'Enter a full link like https://example.com/job',
      );
      expect(api.calls('POST', URL)).toBe(0);
    },
  );

  it('opens "More details" when the error is inside it', async () => {
    const { api, user, form, text, save } = await openForm();
    await user.type(text('Company'), 'Acme');
    await user.type(text('Position'), 'Developer');
    await user.click(form.getByText('More details'));
    await user.type(text('Contact email'), 'ana@acme');
    await user.click(form.getByText('More details'));

    await save();

    expect(form.getByRole('group')).toHaveAttribute('open');
    expect(text('Contact email')).toHaveFocus();
    expect(text('Contact email')).toHaveAccessibleDescription(
      'Enter an email like name@example.com',
    );
    expect(api.calls('POST', URL)).toBe(0);
  });

  it.each([
    [500, 'Server error'],
    ['network', "Couldn't reach JobTrack. Try again."],
  ] as const)('keeps what was typed when saving fails (%s)', async (failure, message) => {
    const { api, user, form, text, save } = await openForm();
    await user.type(text('Company'), 'Acme');
    await user.type(text('Position'), 'Developer');
    api.failNext('POST', URL, failure);

    await save();

    expect(await form.findByRole('alert')).toHaveTextContent(message);
    expect(text('Company')).toHaveValue('Acme');

    await save();
    expect(await within(column('Wishlist')).findByText('Acme')).toBeInTheDocument();
  });

  it('does not send twice, or close, while saving', async () => {
    const { api, user, form, text, save } = await openForm();
    await user.type(text('Company'), 'Acme');
    await user.type(text('Position'), 'Developer');
    const release = api.holdNext('POST', URL);
    await save();

    await user.click(await form.findByRole('button', { name: 'Adding…' }));
    await user.keyboard('{Escape}');

    expect(api.calls('POST', URL)).toBe(1);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    release();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('closes at once with Escape when nothing was typed', async () => {
    const { user } = await openForm();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(openButton()).toHaveFocus();
  });

  it('asks before discarding what was typed', async () => {
    const { user, form, text } = await openForm();
    await user.type(text('Company'), 'Acme');

    await user.keyboard('{Escape}');
    expect(form.getByText('Discard this application?')).toBeInTheDocument();
    expect(form.getByRole('button', { name: 'Keep editing' })).toHaveFocus();

    await user.click(form.getByRole('button', { name: 'Keep editing' }));
    expect(text('Company')).toHaveValue('Acme');

    await user.click(form.getByRole('button', { name: 'Cancel' }));
    await user.click(form.getByRole('button', { name: 'Discard' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // It opens empty again.
    await user.click(openButton());
    expect(screen.getByRole('textbox', { name: 'Company' })).toHaveValue('');
  });

  it('shows the optional facts in the card details', async () => {
    const { user, form, text, save } = await openForm();
    await user.type(text('Company'), 'Acme');
    await user.type(text('Position'), 'Developer');
    await user.type(text('Job link'), 'https://acme.com/jobs/1');
    await user.click(form.getByText('More details'));
    await user.selectOptions(form.getByRole('combobox', { name: 'Work mode' }), 'On-site');
    await user.selectOptions(form.getByRole('combobox', { name: 'Source' }), 'Referral');
    await user.type(text('Contact email'), 'ana@acme.com');
    await save();

    await user.click(await screen.findByRole('button', { name: /Acme/ }));

    const details = within(screen.getByRole('dialog', { name: 'Acme' }));
    expect(details.getByRole('link', { name: 'https://acme.com/jobs/1' })).toHaveAttribute(
      'href',
      'https://acme.com/jobs/1',
    );
    expect(details.getByText('On-site')).toBeInTheDocument();
    expect(details.getByText('Referral')).toBeInTheDocument();
    expect(details.getByText('ana@acme.com')).toBeInTheDocument();
  });
});
