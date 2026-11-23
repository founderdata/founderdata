import { describe, expect, it } from 'vitest';
import { keepsPrevious } from '../src/dashboard/lib/useApi';

// UX round 4, lane B: a filter chip never sits above numbers it did not filter.
describe('useApi keeps the previous answer only under the same filters', () => {
  const base = '/api/sites/s1/overview?period=30d';
  const us = `${base}&filters=${encodeURIComponent('{"country":"US"}')}`;
  it('keeps it across a period change', () => {
    expect(keepsPrevious(base, '/api/sites/s1/overview?period=7d')).toBe(true);
    expect(keepsPrevious(us, us.replace('30d', '7d'))).toBe(true);
  });
  it('drops it when a filter is added, changed or removed', () => {
    expect(keepsPrevious(base, us)).toBe(false);
    expect(keepsPrevious(us, `${base}&filters=${encodeURIComponent('{"country":"US","channel":"Organic Search"}')}`)).toBe(false);
    expect(keepsPrevious(us, base)).toBe(false);
  });
});

describe('a link with filters no route takes', () => {
  it('names the bad key and keeps the good ones for Clear', async () => {
    const { queryProblem, readQuery } = await import('../src/dashboard/lib/useQueryState');
    const q = readQuery(`?period=30d&filters=${encodeURIComponent('{"campaign":"x","country":"US","prop:plan":"pro"}')}`);
    const p = queryProblem(q)!;
    expect(p.count).toBe(1);
    expect(p.text).toBe('FounderData has no "campaign" filter. It came with this link.');
    expect(p.filters).toEqual({ country: 'US', 'prop:plan': 'pro' });
    expect(queryProblem(readQuery(`?filters=${encodeURIComponent('{"utm_campaign":"x"}')}`))).toBeNull();
    expect(queryProblem(readQuery(`?filters=${encodeURIComponent('{"country":3}')}`))?.count).toBe(1);
    expect(readQuery('?filters=[1]').filters).toEqual({});
  });
});

describe('a hand-written range', () => {
  it('reads from and to as a custom range, turned round when written end first', async () => {
    const { readQuery } = await import('../src/dashboard/lib/useQueryState');
    expect(readQuery('?from=2026-11-10&to=2026-11-01')).toMatchObject({ period: 'custom', from: '2026-11-01', to: '2026-11-10' });
    expect(readQuery('?period=30d')).toMatchObject({ period: '30d', from: undefined });
    expect(readQuery('')).toMatchObject({ period: '30d' });
  });
});

describe('keyLabel writes common acronyms the usual way', () => {
  it('reads 3ds_failed as 3DS failed', async () => {
    const { keyLabel } = await import('../src/dashboard/lib/format');
    expect(keyLabel('3ds_failed')).toBe('3DS failed');
    expect(keyLabel('user_id')).toBe('User ID');
    expect(keyLabel('ios_version')).toBe('iOS version');
    expect(keyLabel('user_state')).toBe('User state');
  });
});
