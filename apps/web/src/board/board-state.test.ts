import { describe, expect, it } from 'vitest';
import { anApplication } from '../test/api-mock';
import { canDrop, dropState, moveApplication } from './board-state';

describe('canDrop', () => {
  it('accepts only the statuses in allowedNext', () => {
    const offer = anApplication({ status: 'OFFER' });

    expect(canDrop(offer, 'ACCEPTED')).toBe(true);
    expect(canDrop(offer, 'WITHDRAWN')).toBe(true);
    expect(canDrop(offer, 'APPLIED')).toBe(false);
    expect(canDrop(offer, 'OFFER')).toBe(false);
  });

  it('rejects every drop for a final status', () => {
    expect(canDrop(anApplication({ status: 'REJECTED' }), 'OFFER')).toBe(false);
  });
});

describe('dropState', () => {
  it('marks the origin, valid and invalid targets of the dragged card', () => {
    const offer = anApplication({ status: 'OFFER' });

    expect(dropState('OFFER', null)).toBe('idle');
    expect(dropState('OFFER', offer)).toBe('origin');
    expect(dropState('ACCEPTED', offer)).toBe('valid');
    expect(dropState('APPLIED', offer)).toBe('invalid');
  });
});

describe('moveApplication', () => {
  it('returns a new list with only that application moved and no moves until the API answers', () => {
    const acme = anApplication({ company: 'Acme', status: 'APPLIED' });
    const globex = anApplication({ company: 'Globex', status: 'OFFER' });
    const before = [acme, globex];

    const after = moveApplication(before, acme.id, 'SCREENING');

    expect(after).toEqual([{ ...acme, status: 'SCREENING', allowedNext: [] }, globex]);
    expect(before[0]).toBe(acme);
    expect(acme.status).toBe('APPLIED');
    expect(after[1]).toBe(globex);
  });
});
