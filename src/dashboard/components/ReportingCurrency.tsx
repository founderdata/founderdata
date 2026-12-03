import { useEffect, useState } from 'react';
import { api, isViewer } from '../lib/api';
import { SettingsCard } from './setup/kit';
import { SkeletonText, toast } from './ui';

/**
 * The reporting currency (src/worker/reporting.ts, docs/API.md "Reporting currency"): the one currency Home, the
 * iPhone and the read API add every site's money up in. Each site keeps its own currency on its own pages.
 */
export interface ReportingCc {
  currency: string;
  source: 'setting' | 'sites' | 'default';
  saved: string | null;
  siteCurrencies: { currency: string; sites: number }[];
}

/** Every ISO 4217 code the browser knows, for the picker; the common ones when it knows none. */
const CODES: string[] = (() => {
  try {
    const all = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('currency');
    if (all?.length) return all;
  } catch {
    // Older browsers: the short list below.
  }
  return ['AUD', 'BRL', 'CAD', 'CHF', 'CNY', 'DKK', 'EUR', 'GBP', 'INR', 'JPY', 'KRW', 'MXN', 'NOK', 'NZD', 'PLN', 'SEK', 'SGD', 'USD'];
})();

const nameOf = (cc: string) => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'currency' }).of(cc) ?? cc;
  } catch {
    return cc;
  }
};

/** Settings, under General: the currency Home adds money up in. */
export function ReportingCurrencySection() {
  const [data, setData] = useState<ReportingCc | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<ReportingCc>('/api/settings/reporting-currency').then(setData, (e: Error) => setError(e.message));
  }, []);
  if (!data)
    return (
      <SettingsCard id="reporting-currency" title="Reporting currency">
        {error ? <p className="text-sm text-red-600">{error}</p> : <SkeletonText lines={2} />}
      </SettingsCard>
    );
  const viewer = isViewer();

  const save = async (currency: string | null) => {
    setBusy(true);
    setError(null);
    try {
      const next = await api<ReportingCc>('/api/settings/reporting-currency', { method: 'PUT', json: { currency } });
      setData(next);
      toast(currency ? `Saved. Home now counts money in ${next.currency}.` : `Saved. Home counts in ${next.currency}, the currency most of your sites use.`, 'ok');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // The sites' currencies first, then every other code.
  const mine = data.siteCurrencies.map((s) => s.currency);
  const rest = CODES.filter((c) => !mine.includes(c));
  const others = data.siteCurrencies.filter((s) => s.currency !== data.currency);
  const why =
    data.source === 'setting'
      ? 'You picked it.'
      : data.source === 'sites'
        ? data.siteCurrencies.length > 1
          ? 'Most of your sites use it, so FounderData picked it.'
          : 'Every site uses it, so FounderData picked it.'
        : 'No site has a currency yet.';

  return (
    <SettingsCard
      id="reporting-currency"
      title="Reporting currency"
      desc="Home, the iPhone app and the read API add up every site's revenue and MRR in this currency. Each site's own page keeps the site's currency."
    >
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 sm:max-w-xs">
          <label className="label" htmlFor="reporting-cc">
            Currency
          </label>
          <select id="reporting-cc" className="input" value={data.currency} disabled={viewer || busy} onChange={(e) => save(e.target.value)}>
            <optgroup label="Your sites">
              {mine.map((c) => (
                <option key={c} value={c}>
                  {c}, {nameOf(c)}
                </option>
              ))}
            </optgroup>
            <optgroup label="Other currencies">
              {rest.map((c) => (
                <option key={c} value={c}>
                  {c}, {nameOf(c)}
                </option>
              ))}
            </optgroup>
          </select>
        </div>
        {!viewer && data.saved && (
          <button className="btn" disabled={busy} onClick={() => save(null)}>
            Follow the sites
          </button>
        )}
      </div>
      <p className="mt-2 text-[13px] text-stone-500">
        Now {data.currency}. {why}
        {others.length > 0 &&
          ` ${others.map((s) => `${s.sites === 1 ? '1 site' : `${s.sites} sites`} in ${s.currency}`).join(', ')} ${others.length === 1 && others[0].sites === 1 ? 'converts' : 'convert'} at today's exchange rate.`}
      </p>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </SettingsCard>
  );
}
