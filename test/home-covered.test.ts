// Home's "Worth a look" leaves out what Needs you lists, and what the owner muted there (src/dashboard/lib/covered.ts).
import { afterEach, describe, expect, it } from 'vitest';
import { COVERABLE, setCovered, withoutCovered } from '../src/dashboard/lib/covered';

const items = [
  { siteId: 'a', kind: 'quiet' as const, text: 'A is quiet' },
  { siteId: 'b', kind: 'quiet' as const, text: 'B is quiet' },
  { siteId: 'a', kind: 'traffic_down' as const, text: 'A fell' },
  { siteId: 'a', kind: 'payments_stopped' as const, text: 'A payments' },
];

describe('covered problems', () => {
  afterEach(() => setCovered([]));

  it('drops an item only when the same kind on the same site is covered', () => {
    const cover = new Set(['quiet:a', 'payments_stopped:a']);
    expect(withoutCovered(items, cover).map((i) => i.text)).toEqual(['B is quiet', 'A fell']);
    expect(withoutCovered(items, new Set())).toBe(items);
  });

  it('covers only the kinds Needs you also holds as Fix cards', () => {
    expect([...COVERABLE].sort()).toEqual(['payments_stopped', 'quiet', 'webhook_refused']);
  });
});
