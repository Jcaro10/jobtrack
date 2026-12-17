import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { fakeApi } from './test/api-mock';
import { renderWithQuery } from './test/render';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('renders the product name as the main heading and the board', async () => {
    fakeApi([]);

    renderWithQuery(<App />);

    expect(screen.getByRole('heading', { level: 1, name: 'JobTrack' })).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: /^Applied\b/ })).toBeInTheDocument();
  });
});
