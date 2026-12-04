/**
 * A count beside a nav entry or a tab: how many things wait (Brief's queue, unread mail). Ink on a quiet tint, so a
 * count never reads as an alarm; `broken` turns it red, and only for a count of things that are broken or at risk.
 * The number is part of the link's name for a screen reader: pass `label` ("3 need you") when the count needs words.
 */
export function CountBadge({ count, broken = false, label, className = '' }: { count: number; broken?: boolean; label?: string; className?: string }) {
  if (count <= 0) return null;
  const tone = broken ? 'bg-red-600 text-[#fff] dark:text-onFill' : 'bg-ink/[0.08] text-stone-700';
  return (
    <span className={`inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold leading-none tabular-nums ${tone} ${className}`}>
      <span aria-hidden={label ? true : undefined}>{count > 99 ? '99+' : count}</span>
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}
