// Answers for a request no route takes: 405 for a read route called with another method, and 404 for a file that does
// not exist (index.ts uses both).
import type { Context, Hono, Next } from 'hono';
import type { AppEnv } from './env';

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

/** A Hono path ("/api/v1/notes/:id/impact", "/api/v1/export/:table{.+}", "/x/*") as a regular expression. */
function pathPattern(path: string): RegExp {
  let re = '';
  for (const part of path.split('/').slice(1)) {
    const param = /^:\w+(?:\{(.+)\})?(\?)?$/.exec(part);
    if (param) re += param[2] ? `(?:/(?:${param[1] ?? '[^/]+'}))?` : `/(?:${param[1] ?? '[^/]+'})`;
    else if (part === '*') re += '(?:/.*)?';
    else re += '/' + part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re || '/'}$`);
}

let table: { method: string; re: RegExp }[] | null = null;

/** Routes outside /api/v1 that answer 405 too: the tracker's and the SDK's. */
const EVENT_PATHS = ['/api/event', '/api/app/events'];

/**
 * The methods with a route for `path` under /api/v1 (or an EVENT_PATHS path), from the app's own route list. Middleware
 * (method ALL) is not a route.
 */
export function methodsFor(app: Hono<AppEnv>, path: string): string[] {
  table ??= app.routes
    .filter((r) => METHODS.includes(r.method) && (r.path.startsWith('/api/v1/') || EVENT_PATHS.includes(r.path)))
    .map((r) => ({ method: r.method, re: pathPattern(r.path) }));
  return [...new Set(table.filter((r) => r.re.test(path)).map((r) => r.method))];
}

/**
 * /api/v1 and EVENT_PATHS middleware: a path that has routes, none of them for this method, answers 405 with Allow. Without it a POST
 * to a read route got whatever the route's middleware said first ("This key covers all sites"), or 404.
 */
export async function wrongMethod(app: Hono<AppEnv>, c: Context<AppEnv>, next: Next) {
  const method = c.req.method === 'HEAD' ? 'GET' : c.req.method;
  if (!METHODS.includes(method)) return next();
  const allowed = methodsFor(app, c.req.path);
  if (!allowed.length || allowed.includes(method)) return next();
  return c.json({ error: `${c.req.path} takes ${allowed.join(' or ')}, not ${method}.` }, 405, { allow: allowed.join(', ') });
}

/**
 * A path that names a file: anything under /.well-known/, or a last segment with an extension other than .html. Not
 * the dashboard's own pages under /site/ and /share/, whose addresses carry a page path such as /docs/guide.pdf. When
 * the assets answer such a path with the dashboard page, the file does not exist (index.ts).
 */
export const namesFile = (path: string) =>
  path.startsWith('/.well-known/') ||
  (!/^\/(site|share)\//.test(path) && /\.(?!html?$)[A-Za-z0-9]{1,8}$/.test(path.slice(path.lastIndexOf('/') + 1)));
