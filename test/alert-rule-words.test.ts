// The alert rules' words (src/dashboard/lib/alert-rules.ts), used by Settings and Pro's Alert rules page: where a rule
// sends, and "Firing now" instead of "Over the line" (round 7 critique 1, errors-15).
import { describe, expect, it } from 'vitest';
import { channelLabel, channelsCovering, plainRuleError, ruleDestinations, ruleFormError, ruleState } from '../src/dashboard/lib/alert-rules';

describe('alert rules: where a rule sends and its state', () => {
  it('names the destinations and says Firing now instead of Over the line', () => {
    const channels = [
      { kind: 'slack' as const, name: '#growth', sites: null },
      { kind: 'email' as const, name: 'Founders', sites: ['other'] },
      { kind: 'discord' as const, name: '', sites: ['demo0001'] },
    ];
    const r = { channels: true, push: true, webhook_url: 'https://hooks.example.com/x', site_id: 'demo0001' };
    expect(ruleDestinations(r, channels)).toBe('Slack #growth, Discord, iPhone push, webhook hooks.example.com');
    expect(ruleDestinations({ ...r, all_sites: true, push: false, webhook_url: null }, channels)).toBe('Slack #growth, Email Founders, Discord');
    expect(ruleDestinations({ ...r, push: false, webhook_url: null }, [])).toBe('notification channels (none covers this site yet)');
    expect(ruleDestinations({ ...r, channels: false, push: false, webhook_url: 'agent.example.com/••••data' }, [])).toBe('webhook agent.example.com');
    expect(ruleDestinations(r, null)).toBeNull();
    expect(channelLabel({ kind: 'slack', name: 'Slack alerts' })).toBe('Slack alerts');
    expect(ruleState({ enabled: true, metric: 'visitors', crossed: ['*'] })).toEqual({ tone: 'error', text: 'Firing now' });
    expect(ruleState({ enabled: true, metric: 'page_google_clicks', crossed: ['/a', '/b'] }).text).toBe('Firing on 2 pages');
    expect(ruleState({ enabled: true, metric: 'new_error', crossed: ['9c48328265cd'] }).text).toBe('1 new error sent');
    expect(ruleState({ enabled: true, metric: 'new_error', crossed: ['9c48328265cd', '11c9286a34fa:back:1795000000000'] }).text).toBe('1 new error, 1 returning error sent');
    expect(ruleState({ enabled: true, metric: 'new_error', crossed: ['11c9286a34fa:back:1795000000000'] }).text).toBe('1 returning error sent');
    expect(ruleState({ enabled: true, metric: 'visitors', crossed: [] })).toEqual({ tone: 'ok', text: 'Not firing' });
    expect(ruleState({ enabled: false, metric: 'visitors', crossed: ['*'] }).text).toBe('Paused');
  });
});

describe('alert rules: which channels a rule reaches', () => {
  it('counts every channel for a rule on all sites and only the covering ones otherwise', () => {
    const channels = [
      { kind: 'slack' as const, name: '#growth', sites: null },
      { kind: 'email' as const, name: 'Founders', sites: ['other'] },
    ];
    expect(channelsCovering({ site_id: 'demo0001' }, channels)).toHaveLength(1);
    expect(channelsCovering({ site_id: 'other' }, channels)).toHaveLength(2);
    expect(channelsCovering({ site_id: '*', all_sites: true }, channels)).toHaveLength(2);
    expect(channelsCovering({ site_id: 'demo0001' }, [])).toEqual([]);
  });
});

describe('alert rules: form errors in plain words', () => {
  const draft = { metric: 'revenue_per_visitor', value: '15', webhook_url: '', channels: true, push: false };
  const base = { fixed: false, keepsWebhook: false, value: 15, absolute: false };

  it('names what to fix without API field names (UX round 4, maya 11, jonas 11)', () => {
    expect(ruleFormError({ ...draft, channels: false }, base)).toBe('Pick where it should go: a webhook, your channels or the iPhone app.');
    // A saved webhook counts as a destination while the field stays empty.
    expect(ruleFormError({ ...draft, channels: false }, { ...base, keepsWebhook: true })).toBeNull();
    expect(ruleFormError({ ...draft, value: '-5' }, { ...base, value: -5, absolute: true })).toBe('Enter a threshold of 0 or more.');
    expect(ruleFormError({ ...draft, value: '' }, { ...base, value: 0 })).toBe('Enter a threshold, such as 15.');
    expect(ruleFormError({ ...draft, value: '0' }, { ...base, value: 0 })).toBe('Enter a percent above 0, such as 15.');
    expect(ruleFormError({ ...draft, metric: 'conversion_rate', value: '150' }, { ...base, value: 150, absolute: true })).toBe('Enter a conversion rate from 0% to 100%.');
    // A rule with a fixed condition has no threshold to check.
    expect(ruleFormError({ ...draft, value: '' }, { ...base, fixed: true, value: 0 })).toBeNull();
    expect(ruleFormError(draft, base)).toBeNull();
  });

  it('rewords the API errors the form can still get', () => {
    expect(plainRuleError('Pick at least one destination: webhook_url, channels or push')).toBe('Pick where it should go: a webhook, your channels or the iPhone app.');
    expect(plainRuleError('threshold is a number, 0 or more')).toBe('Enter a threshold of 0 or more.');
    expect(plainRuleError('webhook_url starts with https://')).toBe('The webhook URL starts with https://.');
    expect(plainRuleError('check_every is one of 15m, 1h')).toBe('Check every is one of 15m, 1h.');
    expect(plainRuleError('Too many rules')).toBe('Too many rules.');
  });
});
