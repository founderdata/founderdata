import { createContext, useContext, type ReactNode } from 'react';
import { isViewer, type Site } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { ProSlot } from '../ProSlot';
import { StatusChip } from '../ui';
import { IntegrationCard } from './kit';
import { useCardStatus } from './status';

/** Which integration cards are open. Settings owns it, so a hash like #stripe can open one from outside. */
export const OpenCtx = createContext<{ open: Set<string>; toggle: (id: string) => void }>({ open: new Set(), toggle: () => undefined });

/**
 * The server checklist rows (GET /api/setup, src/worker/setup-checklist.ts) whose secrets a card needs. The names show in
 * the open card's detail only: the card's own line says what is missing in words.
 */
const SECRET_ROWS: Record<string, string[]> = {
  google: ['google'],
  'x-posts': ['x'],
  'meta-ads': ['meta'],
  'apple-search-ads': ['asa'],
};

function ServerSecrets({ id }: { id: string }) {
  const rows = SECRET_ROWS[id];
  const data = useApi<{ rows: { id: string; secrets?: { name: string; set: boolean }[] }[] }>(rows ? '/api/setup' : null).data;
  const names = (data?.rows ?? []).filter((r) => rows?.some((x) => r.id === x || r.id.startsWith(`${x}:`) || r.id.startsWith(`${x}-`))).flatMap((r) => r.secrets ?? []);
  const unique = [...new Map(names.map((s) => [s.name, s])).values()];
  if (!unique.length) return null;
  return (
    <div className="mt-5 border-t border-stone-200/60 pt-3">
      <p className="text-[12px] font-medium text-stone-500">Server secrets, by name</p>
      <p className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
        {unique.map((s) => (
          <StatusChip key={s.name} tone={s.set ? 'ok' : 'neutral'} className="font-mono">
            {s.name} {s.set ? 'set' : 'not set'}
          </StatusChip>
        ))}
      </p>
    </div>
  );
}

/**
 * An integration card wired to the page: its chip from the shared status, open and closed from Settings. While it is
 * not connected and closed, it offers the two ways to connect it: Set up (opens the card) and Ask your agent (FounderData
 * Pro hands the task to the agent's plan). `offer` false leaves them out, for alternatives such as the payment providers
 * once one of them works.
 */
export function Integration({ id, site, mark, title, desc, children, offer = true }: { id: string; site: Site; mark: ReactNode; title: string; desc: ReactNode; children: ReactNode; offer?: boolean }) {
  const { open, toggle } = useContext(OpenCtx);
  const status = useCardStatus(id, site);
  const isOpen = open.has(id);
  const notConnected = !!status && status.label === 'Not connected';
  const actions =
    offer && notConnected && !isOpen && !isViewer() ? (
      <>
        <button type="button" className="btn btn-sm" onClick={() => toggle(id)} aria-controls={`${id}-body`}>
          Set up
        </button>
        <ProSlot name="handToAgent" siteId={site.id} title={`Connect ${title} for ${site.name}`} evidence={status?.detail ?? `${title} is not connected.`} href={`/site/${site.id}/settings#${id}`} />
      </>
    ) : undefined;
  return (
    <IntegrationCard id={id} mark={mark} title={title} desc={desc} status={status} open={isOpen} onToggle={() => toggle(id)} actions={actions}>
      {children}
      <ServerSecrets id={id} />
    </IntegrationCard>
  );
}
