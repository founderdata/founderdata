import { useId, useMemo, useState, type ReactNode } from 'react';
import type React from 'react';
import { navigate } from '../../App';
import { Favicon } from '../Icons';
import { ProSlot } from '../ProSlot';
import { CardHeaderLink } from './CardHeaderLink';
import { withPeriod } from '../shell/period';
import { agentCanHelp, agentPrompt, type BriefItem, type BriefTone } from './brief';
import { PhoneGlyph, useEntrance } from './shared';
import type { SiteRow } from './types';

// The rows of Needs you and What changed: a glyph, the title (up to two lines, never cut before its money), the
// evidence, and the actions on their own line under it, visible without a hover.

const GLYPH: Record<BriefTone, { ring: string; path: ReactNode; label: string }> = {
  broken: { ring: 'bg-red-50 text-red-700', label: 'Broken', path: <path d="M8 4.3v4.4M8 11.3v.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" /> },
  waits: { ring: 'bg-ink/[0.06] text-stone-600', label: 'Waits on you', path: <path d="M8 4.3v4.4M8 11.3v.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" /> },
  down: { ring: 'bg-stone-100 text-stone-600', label: 'Down', path: <path d="M8 4v8M4.8 8.8 8 12l3.2-3.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /> },
  up: { ring: 'bg-emerald-50 text-emerald-700', label: 'Up', path: <path d="M8 12V4M4.8 7.2 8 4l3.2 3.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /> },
  money: {
    ring: 'bg-revenueSoft text-revenueText',
    label: 'Money at risk',
    path: <path d="M10.4 5.6c-.4-.7-1.3-1.1-2.4-1.1-1.4 0-2.4.7-2.4 1.8 0 2.4 4.9 1.2 4.9 3.6 0 1.1-1.1 1.8-2.5 1.8-1.1 0-2.1-.5-2.5-1.2M8 3.2v1.3M8 11.5v1.3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />,
  },
  idea: { ring: 'bg-revenueSoft text-revenueText', label: 'Worth doing', path: <path d="M5 8h6M8.5 5.5 11 8l-2.5 2.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /> },
  agent: { ring: 'bg-violet-50 text-violet-700', label: 'Agent', path: <path d="M8 3.5 9 7l3.5 1L9 9l-1 3.5L7 9 3.5 8 7 7z" fill="currentColor" /> },
};

function Glyph({ tone }: { tone: BriefTone }) {
  const g = GLYPH[tone];
  return (
    <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${g.ring}`} role="img" aria-label={g.label}>
      <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
        {g.path}
      </svg>
    </span>
  );
}

/** The worth chip: money in the revenue color, a loss in neutral ink (red is for broken), an estimate with "about". */
function Worth({ item }: { item: BriefItem }) {
  if (!item.worth) return null;
  const loss = item.worth.startsWith('−');
  const moneyLike = /[$€£¥]|[A-Z]{3}/.test(item.worth);
  const cls = loss ? 'bg-ink/[0.06] text-stone-700' : moneyLike ? 'bg-revenueSoft text-revenueText' : 'bg-ink/[0.05] text-stone-600';
  return (
    <span className={`inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-medium tabular-nums ${cls}`} title={item.estimate ? 'An estimate for about a month' : undefined}>
      {item.estimate ? `about ${item.worth}` : item.worth}
    </span>
  );
}

const ACTION = 'fd-hit relative z-10 inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors duration-fast sm:h-7 sm:px-2.5';

/**
 * Core's stand-in for Pro's Hand to agent: copies a prompt with the title, the evidence and the screen, for any coding
 * agent that has the FounderData MCP server. Violet, like everything the agent does.
 */
function CopyForAgent({ item }: { item: BriefItem }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={`${ACTION} text-violet-700 hover:bg-violet-50`}
      title="Copies a prompt for your coding agent with this item and its evidence"
      onClick={() => {
        navigator.clipboard?.writeText(agentPrompt(item, window.location.origin)).then(
          () => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          },
          () => undefined,
        );
      }}
    >
      <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        {copied ? <path d="M3.5 8.5 6.5 11.5 12.5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /> : <path d="M8 2.5 9.1 6.4 13 7.5 9.1 8.6 8 12.5 6.9 8.6 3 7.5 6.9 6.4z" />}
      </svg>
      <span aria-live="polite">{copied ? 'Copied' : 'Copy for agent'}</span>
    </button>
  );
}

/** Hand to agent: Pro's button (props siteId, title, evidence, href, itemId), core's copy button otherwise. */
export function HandToAgent({ item }: { item: BriefItem }) {
  return <ProSlot name="handToAgent" siteId={item.places[0]?.id ?? null} title={item.title} evidence={item.evidence} href={item.href} itemId={item.id} fallback={<CopyForAgent item={item} />} />;
}

function PlaceIcon({ id, sites }: { id: string; sites: Map<string, SiteRow> }) {
  const s = sites.get(id);
  if (!s) return null;
  return s.kind === 'app' ? <PhoneGlyph size={14} /> : <Favicon domain={s.domain} size={14} />;
}

/** Opens an in-app link in place, keeping the period on screen; a new tab or window keeps the browser's own behavior. */
function openHref(e: React.MouseEvent, href: string) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  navigate(href);
}

/**
 * One row (decision 7): the title wraps to two lines and stretches its click over the row; the worth chip sits beside
 * it. Under the evidence, the actions have their own line, visible at rest on every screen: Hand to agent (only on an
 * item with something to do), Evidence, and the products of a grouped row. On a phone the line wraps.
 */
export function BriefRow({ item, sites, agent = true }: { item: BriefItem; sites: Map<string, SiteRow>; agent?: boolean }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  // Evidence opens what the two lines do not hold: the server's other sentences, an estimate's basis.
  const detail = item.detail ?? (item.evidence.length > 150 ? item.evidence : undefined);
  const hasMore = !!detail || item.places.length > 1;
  const href = withPeriod(item.href);
  const handOff = agent && agentCanHelp(item);
  return (
    <li className="group relative rounded-[14px] transition-colors duration-fast hover:bg-stone-50 dark:hover:bg-ink/[0.03]">
      <div className="flex gap-3 px-3 py-3">
        <Glyph tone={item.tone} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-3">
            <a
              href={href}
              onClick={(e) => openHref(e, href)}
              className="min-w-0 flex-1 text-[14px] font-medium leading-5 text-ink outline-none after:absolute after:inset-0 after:rounded-[14px] focus-visible:after:ring-2 focus-visible:after:ring-focus"
            >
              <span className="line-clamp-2">
                {item.places.length === 1 && (
                  <span className="mr-1.5 inline-flex align-[-2px]" aria-hidden="true">
                    <PlaceIcon id={item.places[0].id} sites={sites} />
                  </span>
                )}
                {item.title}
              </span>
            </a>
            <span className="relative shrink-0">
              <Worth item={item} />
            </span>
          </div>
          {item.evidence && <p className="mt-0.5 line-clamp-2 text-[13px] leading-5 text-stone-500">{item.evidence}</p>}
          {(handOff || hasMore) && (
            <div className="-ml-2.5 mt-1.5 flex flex-wrap items-center gap-x-1 gap-y-1">
              {handOff && <HandToAgent item={item} />}
              {hasMore && (
                <button type="button" className={`${ACTION} text-stone-500 hover:bg-ink/[0.05] hover:text-ink`} aria-expanded={open} aria-controls={panel} onClick={() => setOpen((o) => !o)}>
                  {item.places.length > 1 && !detail ? `${item.places.length} products` : 'Evidence'}
                  <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`transition-transform duration-fast ${open ? 'rotate-180' : ''}`}>
                    <path d="m4 6 4 4 4-4" />
                  </svg>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      {open && hasMore && (
        <div id={panel} className="relative z-10 mb-2 ml-[3.25rem] mr-3 animate-fade border-t border-stone-200/60 pt-2 text-[13px] leading-relaxed text-stone-500">
          {detail && <p>{detail}</p>}
          {item.places.length > 1 && (
            <ul className={`flex flex-wrap gap-1.5 ${detail ? 'mt-2' : ''}`}>
              {item.places.map((p) => (
                <li key={p.id}>
                  <a
                    href={withPeriod(p.href)}
                    onClick={(e) => openHref(e, withPeriod(p.href))}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink/[0.045] px-3 text-xs font-medium text-stone-600 transition-colors duration-fast hover:bg-ink/[0.08] hover:text-ink sm:h-8"
                  >
                    <PlaceIcon id={p.id} sites={sites} />
                    {p.name}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

/**
 * A list of rows with "See all N" after `shown`. `all` and `onAll` let the card's header open the full list too; without
 * them the list keeps its own state.
 */
export function BriefRows({ items, sites, shown, label, agent = true, all: allProp, onAll }: { items: BriefItem[]; sites: SiteRow[]; shown: number; label: string; agent?: boolean; all?: boolean; onAll?: (all: boolean) => void }) {
  const [own, setOwn] = useState(false);
  const all = allProp ?? own;
  const setAll = (v: boolean) => (onAll ? onAll(v) : setOwn(v));
  const entrance = useEntrance();
  const byId = useMemo(() => new Map(sites.map((s) => [s.id, s])), [sites]);
  const list = all ? items : items.slice(0, shown);
  return (
    <>
      <ul className={`${entrance} px-2`} aria-label={label}>
        {list.map((it) => (
          <BriefRow key={it.id} item={it} sites={byId} agent={agent} />
        ))}
      </ul>
      {items.length > shown && (
        <div className="px-5 pb-3 pt-1">
          <button type="button" className="btn-xs" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? 'Show fewer' : `See all ${items.length}`}
          </button>
        </div>
      )}
      {items.length <= shown && <div className="pb-2" />}
    </>
  );
}

/**
 * A section title in sentence case, with an optional count and a line on the right. With `href` (or `onOpen`) the whole
 * header is one link to the card's page (CardHeaderLink, round 2 decision 2), and `right` is its muted note.
 */
export function SectionTitle({ id, title, count, tone = 'ink', right, href, onOpen, label }: { id: string; title: string; count?: number; tone?: 'ink' | 'red'; right?: ReactNode; href?: string | null; onOpen?: () => void; label?: string }) {
  if (href || onOpen) return <CardHeaderLink id={id} title={title} count={count} tone={tone} meta={right} href={href} onOpen={onOpen} label={label} />;
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 px-5 pt-3">
      <h2 id={id} className="flex items-center gap-2 text-[17px] font-medium tracking-[-0.02em] text-ink">
        {title}
        {count !== undefined && count > 0 && (
          <span className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${tone === 'red' ? 'bg-red-50 text-red-700' : 'bg-ink/[0.07] text-stone-600'}`}>{count}</span>
        )}
      </h2>
      {right}
    </div>
  );
}

/**
 * Core's Needs you: broken first, then money at risk, then what waits (sortNeeds). Five rows, then See all. Core has
 * no Needs you page, so the header opens the full list here; `href` (a Pro build's /needs-you) makes it a link.
 */
export function NeedsYouList({ items, sites, viewer, href }: { items: BriefItem[]; sites: SiteRow[]; viewer: boolean; href?: string | null }) {
  const broken = items.some((i) => i.tone === 'broken');
  const [all, setAll] = useState(false);
  const SHOWN = 5;
  const expand = !href && items.length > SHOWN ? () => setAll((a) => !a) : undefined;
  return (
    <section className="card overflow-hidden" aria-labelledby="needs-title">
      <SectionTitle id="needs-title" title="Needs you" count={items.length} tone={broken ? 'red' : 'ink'} href={href} onOpen={expand} label={expand ? (all ? 'Needs you, show fewer' : `Needs you, see all ${items.length}`) : undefined} />
      {items.length ? (
        <BriefRows items={items} sites={sites} shown={SHOWN} label="Needs you" agent={!viewer} all={all} onAll={setAll} />
      ) : (
        <div className="px-5 pb-6 pt-2">
          <p className="text-[22px] font-[520] leading-7 tracking-[-0.02em] text-ink">Nothing needs you.</p>
          <p className="mt-1 text-[13px] text-stone-500">Payments, tracking and setup report no problem.</p>
        </div>
      )}
    </section>
  );
}

/**
 * What changed, ranked by the money at stake. Six rows, then See all. In a Pro build the header opens the Plan, where
 * the agent's changes and their verdicts live (`href`); in core it opens the full list here.
 */
export function WhatChanged({ items, sites, viewer, href }: { items: BriefItem[]; sites: SiteRow[]; viewer: boolean; href?: string | null }) {
  const [all, setAll] = useState(false);
  const SHOWN = 6;
  const expand = !href && items.length > SHOWN ? () => setAll((a) => !a) : undefined;
  return (
    <section className="card overflow-hidden" aria-labelledby="changed-title">
      <SectionTitle
        id="changed-title"
        title="What changed"
        right={items.length > 1 ? <span className="text-xs text-stone-400">Most money at stake first</span> : undefined}
        href={href}
        onOpen={expand}
        label={href ? 'What changed, open the plan' : undefined}
      />
      {items.length ? (
        <BriefRows items={items} sites={sites} shown={SHOWN} label="What changed" agent={!viewer} all={all} onAll={setAll} />
      ) : (
        <p className="px-5 pb-5 pt-1 text-[13px] text-stone-500">No product's revenue moved by a fifth or more, and no product's traffic halved or doubled.</p>
      )}
    </section>
  );
}
