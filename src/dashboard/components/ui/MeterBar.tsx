export type MeterTone = 'visitors' | 'revenue' | 'muted';
const FILL: Record<MeterTone, string> = { visitors: 'bg-visitors', revenue: 'bg-revenue', muted: 'bg-stone-400' };

/**
 * The thin share bar used in tables and breakdowns: 4 px tall, a stone track, a fill that grows by transform (never by
 * width). `share` is a fraction of the track, 0 to 1. Blue is visitors, coral is revenue, `muted` is neither.
 * Decorative by default; pass `label` ("34% of visitors") when the bar is the only place the share is written.
 */
export function MeterBar({ share, tone = 'visitors', label, className = '' }: { share: number; tone?: MeterTone; label?: string; className?: string }) {
  const s = Number.isFinite(share) ? Math.max(0, Math.min(1, share)) : 0;
  // A width in `className` (w-24) replaces the default: w-full would otherwise win over w-24 in the
  // stylesheet and push the label next to the bar down to nothing.
  const width = /(^|\s)(sm:|md:|lg:|xl:)?w-/.test(className) ? '' : 'w-full';
  return (
    <div
      className={`h-1 ${width} overflow-hidden rounded-full bg-stone-100 ${className}`.replace(/\s+/g, ' ').trim()}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <div
        className={`h-full w-full rounded-full ${FILL[tone]} transition-transform duration-slower ease-out`}
        style={{ transform: `translateX(${((s - 1) * 100).toFixed(2)}%)` }}
      />
    </div>
  );
}
