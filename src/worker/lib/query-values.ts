import type { Context } from 'hono';

/**
 * Why a query value is outside `allowed`, or null, with the text `kind` and `show` answer. An absent or empty value
 * takes the route's default. A typo used to answer the default as if it had been asked for (model=zz read as last).
 */
export function valueError(c: Context, name: string, allowed: readonly string[]): string | null {
  const v = c.req.query(name);
  if (v === undefined || v === '' || allowed.includes(v)) return null;
  return `${name} is one of ${allowed.join(', ')}`;
}

/**
 * The MCP tools take `view`; /api/v1 gives most views a path of their own. `here` are the views this route answers;
 * another view gets the path that answers it, an unknown one the list.
 */
export function viewError(c: Context, route: string, here: readonly string[], paths: Record<string, string>): string | null {
  const v = c.req.query('view');
  if (v === undefined || v === '' || here.includes(v)) return null;
  if (Object.hasOwn(paths, v)) return `view ${v} has its own path: ${paths[v]}. /api/v1/${route} answers ${here.join(', ')}`;
  // Only the views this route answers are values to send here; the rest are named with their own paths.
  const elsewhere = Object.entries(paths).map(([k, p]) => `${k} (${p})`);
  return `view is one of ${here.join(', ')}${elsewhere.length ? `. Other views have their own paths: ${elsewhere.join(', ')}` : ''}`;
}
