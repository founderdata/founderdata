import { useId, useMemo, useState, type ReactNode } from 'react';
import { navigate } from '../../App';
import { Favicon } from '../Icons';
import { ProSlot } from '../ProSlot';
import { agentPrompt, type BriefItem, type BriefTone } from './brief';
import { PhoneGlyph, useEntrance } from './shared';
import type { SiteRow } from './types';

// The rows of Needs you and What changed: about 64 px each, a glyph, the title, one line of evidence, and the actions.

const GLYPH: Record<BriefTone, { ring: string; path: ReactNode; label: string }> = {
  broken: { ring: 'bg-red-50 text-red-700', label: 'Broken', path: <path d="M8 4.3v4.4M8 11.3v.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" /> },
  waits: { ring: 'bg-amber-50 text-amber-700', label: 'Waits on you', path: <path d="M8 4.3v4.4M8 11.3v.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" /> },
  down: { ring: 'bg-stone-100 text-stone-600', label: 'Down', path: <path d="M8 4v8M4.8 8.8 8 12l3.2-3.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /> },
  up: { ring: 'bg-emerald-50 text-emerald-700', label: 'Up', path: <path d="M8 12V4M4.8 7.2 8 4l3.2 3.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /> },
  money: { ring: 'bg-revenueSoft text-revenueText', label: 'Revenue', path: <path d="m8 3.8 1.3 2.7 3 .4-2.2 2 .6 2.9L8 10.4l-2.7 1.4.6-2.9-2.2-2 3-.4z" fill="currentColor" /> },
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

/** The worth chip: money in the revenue color, a loss in red, an estimate with "about". */
function Worth({ item }: { item: BriefItem }) {
  if (!item.worth) return null;
  const loss = item.worth.startsWith('−');
  const moneyLike = /[$€£¥]|[A-Z]{3}/.test(item.worth);
  const cls = loss ? 'bg-red-50 text-red-700' : moneyLike ? 'bg-revenueSoft text-revenueText' : 'bg-ink/[0.05] text-stone-600';
  return (
    <span className={`inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-medium tabular-nums ${cls}`} title={item.estimate ? 'An estimate for about a month' : undefined}>
      {item.estimate ? `about ${item.worth}` : item.worth}
    </span>
  );
}

function Arrow() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="transition-transform duration-fast group-hover/open:translate-x-0.5">
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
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

/**
 * One row. The title stretches its click over the row and opens `href`; Hand to agent, Evidence and the product links
 * sit above it. On a pointer screen the secondary actions show on hover or focus; on touch they always show.
 */
export function BriefRow({ item, sites, agent = true }: { item: BriefItem; sites: Map<string, SiteRow>; agent?: boolean }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  // A long evidence line truncates on a wide screen, so Evidence opens it in full.
  const detail = item.detail ?? (item.evidence.length > 64 ? item.evidence : undefined);
  const hasMore = !!detail || item.places.length > 1;
  // A phone shows two lines of evidence, about 84 characters at 390 px: when that is all Evidence would open, it goes.
  const phoneFits = !item.detail && item.places.length <= 1 && item.evidence.length <= 84;
  const reveal = 'sm:[@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-fast';
  return (
    <li className="group relative rounded-[14px] transition-colors duration-fast hover:bg-stone-50">
      <div className="flex flex-wrap gap-x-3 gap-y-2 px-3 py-2.5 sm:flex-nowrap sm:items-center">
        <Glyph tone={item.tone} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {item.places.length === 1 && (
              <span className="shrink-0" aria-hidden="true">
                <PlaceIcon id={item.places[0].id} sites={sites} />
              </span>
            )}
            <button
              type="button"
              onClick={() => navigate(item.href)}
              className="min-w-0 text-left text-[14px] font-medium leading-5 text-ink outline-none after:absolute after:inset-0 after:rounded-[14px] focus-visible:after:ring-2 focus-visible:after:ring-focus max-sm:line-clamp-2 sm:truncate"
              title={item.title}
            >
              {item.title}
            </button>
          </div>
          {item.evidence && <p className="mt-0.5 text-[13px] leading-5 text-stone-500 max-sm:line-clamp-2 sm:truncate" title={item.evidence}>{item.evidence}</p>}
        </div>
        {/* On a phone the actions take their own line under the text, at thumb size. */}
        <div className="flex shrink-0 items-center gap-1 max-sm:-mt-1 max-sm:w-full max-sm:pl-10">
          <span className={`flex items-center gap-1 ${reveal}`}>
            {agent && <HandToAgent item={item} />}
            {hasMore && (
              <button type="button" className={`${ACTION} text-stone-500 hover:bg-ink/[0.05] hover:text-ink ${phoneFits ? 'max-sm:hidden' : ''}`} aria-expanded={open} aria-controls={panel} onClick={() => setOpen((o) => !o)}>
                Evidence
              </button>
            )}
          </span>
          <span className="max-sm:order-first">
            <Worth item={item} />
          </span>
          <span className="group/open ml-1 hidden items-center text-stone-400 transition-colors duration-fast group-hover:text-ink sm:flex" aria-hidden="true">
            <Arrow />
          </span>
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
                    href={p.href}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                      e.preventDefault();
                      navigate(p.href);
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-ink/[0.045] px-3 text-xs font-medium text-stone-600 transition-colors duration-fast hover:bg-ink/[0.08] hover:text-ink"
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

/** A list of rows with "See all N" after `shown`. */
export function BriefRows({ items, sites, shown, label, agent = true }: { items: BriefItem[]; sites: SiteRow[]; shown: number; label: string; agent?: boolean }) {
  const [all, setAll] = useState(false);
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
          <button type="button" className="btn-xs" aria-expanded={all} onClick={() => setAll((a) => !a)}>
            {all ? 'Show fewer' : `See all ${items.length}`}
          </button>
        </div>
      )}
      {items.length <= shown && <div className="pb-2" />}
    </>
  );
}

/** A section title in sentence case, with an optional count and a line on the right. */
export function SectionTitle({ id, title, count, tone = 'ink', right }: { id: string; title: string; count?: number; tone?: 'ink' | 'red'; right?: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 px-5 pt-3">
      <h2 id={id} className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] text-ink">
        {title}
        {count !== undefined && count > 0 && (
          <span className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${tone === 'red' ? 'bg-red-50 text-red-700' : 'bg-ink/[0.07] text-stone-600'}`}>{count}</span>
        )}
      </h2>
      {right}
    </div>
  );
}

/** Core's Needs you: broken payments and integrations, quiet products, broken setup steps. Five rows, then See all. */
export function NeedsYouList({ items, sites, viewer }: { items: BriefItem[]; sites: SiteRow[]; viewer: boolean }) {
  const broken = items.some((i) => i.tone === 'broken');
  return (
    <section className="card overflow-hidden" aria-labelledby="needs-title">
      <SectionTitle id="needs-title" title="Needs you" count={items.length} tone={broken ? 'red' : 'ink'} />
      {items.length ? (
        <BriefRows items={items} sites={sites} shown={5} label="Needs you" agent={!viewer} />
      ) : (
        <div className="flex items-center gap-3 px-5 pb-5 pt-1">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3.5 8.5 6.5 11.5 12.5 5" />
            </svg>
          </span>
          <p className="text-[13px] text-stone-500">
            <span className="font-medium text-ink">Nothing needs you.</span> Payments, tracking and setup report no problem.
          </p>
        </div>
      )}
    </section>
  );
}

/** What changed, ranked by the money at stake. Six rows, then See all. */
export function WhatChanged({ items, sites, viewer }: { items: BriefItem[]; sites: SiteRow[]; viewer: boolean }) {
  return (
    <section className="card overflow-hidden" aria-labelledby="changed-title">
      <SectionTitle id="changed-title" title="What changed" right={items.length > 1 ? <span className="text-xs text-stone-400">Most money at stake first</span> : undefined} />
      {items.length ? (
        <BriefRows items={items} sites={sites} shown={6} label="What changed" agent={!viewer} />
      ) : (
        <p className="px-5 pb-5 pt-1 text-[13px] text-stone-500">No product's revenue moved by a fifth or more, and no product's traffic halved or doubled.</p>
      )}
    </section>
  );
}
