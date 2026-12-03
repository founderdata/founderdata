const decimals = new Map<string, number>();

/**
 * Minor-unit digits of a currency (JPY 0, USD 2, KWD 3), from Intl. The Worker and the browser share it. Kept per
 * currency: a new Intl.NumberFormat costs about 50 microseconds, and a query across 25 sites asks 25 times.
 */
export function currencyDecimals(currency: string): number {
  let n = decimals.get(currency);
  if (n === undefined) {
    try {
      n = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
    } catch {
      n = 2;
    }
    if (decimals.size < 500) decimals.set(currency, n);
  }
  return n;
}

/** The currencies the Add site form lists first. */
export const COMMON_CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD', 'SGD', 'JPY', 'BRL'];

/**
 * The currencies a site can report revenue in: the common ones first, then every ISO 4217 code the runtime knows
 * (Intl), and `current` when a site already stores a code outside that list, so the select never drops it.
 */
export function currencyChoices(current?: string | null): string[] {
  let all: string[] = [];
  try {
    all = (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf('currency');
  } catch {
    // An older runtime lists none: the common ones stay.
  }
  const rest = all.filter((c) => !COMMON_CURRENCIES.includes(c));
  const list = [...COMMON_CURRENCIES, ...rest];
  const own = (current ?? '').toUpperCase();
  return own && !list.includes(own) ? [own, ...list] : list;
}

/** "USD, US Dollar" for a code, or the code alone where the runtime has no name for it. */
export function currencyLabel(code: string): string {
  try {
    const name = new Intl.DisplayNames('en', { type: 'currency' }).of(code);
    return name && name !== code ? `${code}, ${name}` : code;
  } catch {
    return code;
  }
}
