import type { ReactNode } from 'react';

export type BadgeTone = 'neutral' | 'ok' | 'warn' | 'error' | 'info' | 'revenue' | 'visitors' | 'agent';

const TONE: Record<BadgeTone, string> = {
  neutral: 'bg-ink/[0.06] text-stone-600',
  ok: 'bg-emerald-50 text-emerald-700',
  warn: 'bg-amber-50 text-amber-800',
  error: 'bg-red-50 text-red-700',
  info: 'bg-sky-50 text-sky-700',
  revenue: 'bg-revenueSoft text-revenueText',
  visitors: 'bg-visitorsSoft text-visitorsText',
  agent: 'bg-agentSoft text-agentText',
};

/**
 * A 20 px pill label inside a row: a kind ("App", "Web"), a role, "New", "Customer". It names what a thing is; a state
 * that can change ("Connected", "Failed") is a StatusChip. `icon` is a 12 px glyph before the text. `revenue` is teal
 * and only for money or a paying person; `visitors` is blue and only for visitor data; `agent` is violet and only for
 * what the coding agent wrote or did.
 */
export function Badge({ tone = 'neutral', icon, children, className = '', title }: { tone?: BadgeTone; icon?: ReactNode; children: ReactNode; className?: string; title?: string }) {
  return (
    <span className={`inline-flex h-5 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[11px] font-medium leading-none ${TONE[tone]} ${className}`} title={title}>
      {icon && (
        <span className="-ml-0.5 inline-flex shrink-0" aria-hidden="true">
          {icon}
        </span>
      )}
      {children}
    </span>
  );
}
