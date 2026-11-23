/**
 * A route's `limit` query parameter, one rule for every /api/v1 route (docs/API.md "Parameters"): empty gives `def`,
 * a value that is not a whole number or is below `min` is an error, and a value above `max` is cut to `max`. Routes
 * used to differ here: some cut and six answered 400, so a script that sent limit=1000 worked on one route and failed
 * on the next. Cutting breaks no caller that worked before.
 */
export function limitParam(raw: string | undefined, def: number, max: number, min = 1): number | { error: string } {
  if (raw === undefined || raw === '') return def;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min) return { error: `limit is a whole number of at least ${min}. The most a page holds is ${max}` };
  return Math.min(n, max);
}
