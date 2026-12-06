/**
 * What the sidebar remembers about the product list between loads (localStorage, a per-viewer convenience): the order
 * of the rows and how many there are. A page that opens on a product has no Brief answer yet, so the rows would rank by
 * today's visitors and then jump into revenue order when the answer lands, and the stand-in would be three rows for a
 * list of six. Remembered, the rows load where they will stay and the stand-in is as tall as the list.
 */
const KEY = 'fd-product-order';

export function rememberOrder(ids: string[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    // Storage can be blocked; the list then loads in its first order.
  }
}

export function rememberedOrder(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** How many stand-in rows to draw: the remembered count, between 1 and 10, else three. */
export function rememberedCount(): number {
  const n = rememberedOrder().length;
  return n ? Math.min(10, n) : 3;
}

/** `rows` in the remembered order; a row the memory does not know keeps its place after the known ones. */
export function inRememberedOrder<T extends { id: string }>(rows: T[], order: string[]): T[] {
  if (!order.length) return rows;
  const at = (id: string) => {
    const i = order.indexOf(id);
    return i < 0 ? order.length : i;
  };
  return rows.map((r, i) => ({ r, i })).sort((a, b) => at(a.r.id) - at(b.r.id) || a.i - b.i).map((x) => x.r);
}
