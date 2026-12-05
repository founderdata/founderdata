/**
 * A count beside a nav entry or a tab: how many things wait (the Brief's Needs you items, unread Inbox threads). Ink on
 * a quiet tint, always, so a count never reads as an alarm. `broken` adds a small red dot on the badge's corner: some of
 * the counted things are broken. The number is part of the link's name for a screen reader, and `label` ("8 unread
 * threads", "10 items wait on you, 2 of them broken") is also the badge's tooltip, so the count says what it counts.
 */
export function CountBadge({ count, broken = false, label, className = '' }: { count: number; broken?: boolean; label?: string; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className={`relative inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-ink/[0.08] px-1.5 text-[11px] font-semibold leading-none tabular-nums text-stone-700 ${className}`}
      title={label}
    >
      <span aria-hidden={label ? true : undefined}>{count > 99 ? '99+' : count}</span>
      {broken && <span className="absolute -right-0.5 -top-0.5 h-[7px] w-[7px] rounded-full bg-red-600 ring-2 ring-paper" aria-hidden="true" />}
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}
