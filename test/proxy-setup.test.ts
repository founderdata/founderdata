import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ProxySetup } from '../src/dashboard/components/setup/Install';
import type { Site } from '../src/dashboard/lib/api';

// The "Behind a proxy" tab of the install steps: the command it shows must run as shown, also on a machine where
// npm run setup never saved the FounderData address.
describe('the proxy command in the dashboard', () => {
  it('names the FounderData address, so it runs on any machine', () => {
    const site = { id: 's1', name: 'Acme', domain: 'www.acme.example' } as Site;
    const html = renderToStaticMarkup(createElement(ProxySetup, { site, origin: 'https://founderdata.example.com' }));
    // The text as shown: the code block wraps each word in a span and marks break points.
    const text = html
      .replace(/<[^>]+>/g, '')
      .replaceAll('&lt;', '<')
      .replaceAll('&gt;', '>');
    expect(text).toContain('npm run proxy -- stats.acme.example --account <cloudflare account id> --origin https://founderdata.example.com');
  });
});
