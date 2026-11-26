/**
 * Keeps markers that sit on a chart's x axis from printing over each other. A chart has one slot per bucket; a marker
 * is `size` px wide, so on a narrow chart several buckets share it. Pure functions, so a test can pin them.
 */

/** Marker slots on the x axis: how many buckets one marker of `size` px covers, at least 1. 0 width means not measured. */
export function bucketsPerMarker(plotWidth: number, buckets: number, size: number): number {
  if (!(plotWidth > 0) || buckets < 1) return 1;
  return Math.max(1, Math.ceil(size / (plotWidth / buckets)));
}

/**
 * Groups buckets that hold a marker: a bucket joins the group before it when it is less than `per` buckets after
 * that group's first bucket. `order` is the chart's buckets, in order. A bucket the chart does not have stands alone.
 */
export function clusterBuckets(marked: string[], order: string[], per: number): string[][] {
  const at = new Map(order.map((b, i) => [b, i]));
  const known = marked.filter((b) => at.has(b)).sort((a, b) => at.get(a)! - at.get(b)!);
  const groups: string[][] = marked.filter((b) => !at.has(b)).map((b) => [b]);
  let first = -Infinity;
  for (const b of known) {
    const i = at.get(b)!;
    if (i - first < per) groups[groups.length - 1].push(b);
    else {
      groups.push([b]);
      first = i;
    }
  }
  return groups;
}

/** From `ranked` (best first), the buckets to keep so that no two are less than `per` buckets apart. */
export function spreadBuckets(ranked: string[], order: string[], per: number): string[] {
  const at = new Map(order.map((b, i) => [b, i]));
  const kept: number[] = [];
  const out: string[] = [];
  for (const b of ranked) {
    const i = at.get(b);
    if (i === undefined) continue;
    if (kept.some((k) => Math.abs(k - i) < per)) continue;
    kept.push(i);
    out.push(b);
  }
  return out;
}
