import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MeterBar } from '../src/dashboard/components/ui/MeterBar';

// A bar next to a label in a flex row, such as "Named instead": w-full also on the bar wins over its w-24 in the
// stylesheet, so the bar took the whole row and the label shrank to nothing.
describe('MeterBar width', () => {
  // The class list of the bar itself, not of the fill inside it.
  const html = (className?: string) => /^<div class="([^"]*)"/.exec(renderToStaticMarkup(createElement(MeterBar, { share: 0.5, className })))![1];

  it('fills its container by default', () => {
    expect(html()).toBe('h-1 w-full overflow-hidden rounded-full bg-stone-100');
    expect(html('mt-1 max-w-[220px]')).toContain('w-full');
  });

  it('drops w-full when the caller sets a width, also at a breakpoint', () => {
    expect(html('w-24')).not.toContain('w-full');
    expect(html('hidden w-10 sm:block')).not.toContain('w-full');
    expect(html('sm:w-10')).not.toContain('w-full');
  });
});
