import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { navigate } from '../App';
import { AddSite } from '../components/AddSite';
import { setupLine } from '../components/home/brief';
import { Progress, StatusMark, StepList, useAnnouncer, WhoIcon, type RowContext } from '../components/onboarding/parts';
import { CopyButton } from '../components/setup/kit';
import { Skeleton, StatusChip, toast } from '../components/ui';
import { isViewer, type Site } from '../lib/api';
import { byWho, counts, estimateLine, requiredOpen, firstSignalWords, isFirstRun, setupPrompt, skipGetStarted, WHO_HINT, WHO_LABEL, type SetupState } from '../lib/setup';
import { useApi } from '../lib/useApi';
import { useSetupState } from '../lib/useSetupState';

/** Get started polls the setup state this often while the tab is visible. */
export const POLL_MS = 5000;

function later() {
  skipGetStarted();
  navigate('/');
}

/** The prompt for the coding agent, in a soft panel with one big copy button. */
function PromptPanel({ prompt }: { prompt: string }) {
  const [all, setAll] = useState(false);
  return (
    <section className="ob-panel p-2 text-left" aria-labelledby="ob-prompt-title">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 pb-2 pt-3 sm:px-5">
        <h2 id="ob-prompt-title" className="text-[13px] font-medium text-stone-500">
          Prompt for Claude Code, Codex or Cursor
        </h2>
        <span className="text-xs text-stone-400">Holds no secrets</span>
      </div>
      <div className="relative rounded-[22px] border border-stone-200/70 bg-white shadow-card">
        <pre
          className={`overflow-hidden whitespace-pre-wrap break-words px-5 pt-4 font-mono text-[12.5px] leading-[1.65] text-stone-600 sm:px-6 sm:pt-5 ${all ? 'pb-4' : 'max-h-[188px] pb-0'}`}
          tabIndex={0}
          aria-label="The prompt"
        >
          {prompt}
        </pre>
        {!all && <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-20 rounded-b-[22px] bg-gradient-to-t from-white via-white/80 to-transparent" />}
      </div>
      <div className="flex flex-col gap-2 px-2 pb-2 pt-3 sm:flex-row sm:items-center sm:px-3">
        <CopyButton value={prompt} label="Copy prompt" className="btn-brand h-12 w-full px-6 text-[15px] sm:w-auto" onCopied={() => toast('Copied. Paste it into your coding agent.', 'ok')} />
        <button type="button" className="btn-ghost btn-pill h-10 sm:h-12" aria-expanded={all} onClick={() => setAll((x) => !x)}>
          {all ? 'Show less' : 'Read all of it'}
        </button>
        <p className="text-[13px] text-stone-500 sm:ml-auto sm:max-w-[15rem] sm:text-right">Open your agent in the folder where you ran setup, then paste.</p>
      </div>
    </section>
  );
}

/** "Waiting for your first visit": breathes while it waits, turns green by itself when the signal arrives. */
function Pulse({ state, onAdd }: { state: SetupState; onAdd: () => void }) {
  const { thing, done } = firstSignalWords(state);
  const noSite = !state.sites.length;
  if (done) {
    return (
      <div className="card flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4 animate-rise">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/70 animate-pop-in" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="m2.5 6.5 2.5 2.5 4.5-6" />
          </svg>
        </span>
        <div className="min-w-0 flex-1 basis-48">
          <div className="text-[15px] font-semibold text-ink">Your first {thing} arrived</div>
          <div className="text-[13px] text-stone-500">{done.evidence ?? done.site?.name}</div>
        </div>
        <button type="button" className="btn btn-pill h-10" onClick={() => navigate(done.site ? `/site/${done.site.id}` : '/')}>
          Open {done.site?.name ?? 'the Brief'}
        </button>
      </div>
    );
  }
  return (
    <div className="card flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
      <span className="relative flex h-10 w-10 shrink-0 items-center justify-center" aria-hidden="true">
        <span className="ob-pulse absolute inset-1.5 rounded-full bg-brand/25" />
        <span className="absolute inset-0 rounded-full ring-1 ring-inset ring-brand/25" />
        <span className="relative h-2.5 w-2.5 rounded-full bg-brand shadow-[0_0_10px_rgb(var(--brand)/0.7)]" />
      </span>
      <div className="min-w-0 flex-1 basis-48">
        <div className="text-[15px] font-semibold text-ink">{noSite ? 'Waiting for your first site' : `Waiting for your first ${thing}`}</div>
        <div className="text-[13px] text-stone-500">{noSite ? 'Add it here, or let your agent add it.' : 'This page checks every 5 seconds and turns green by itself.'}</div>
      </div>
      {noSite && (
        <button type="button" className="btn btn-pill h-10" onClick={onAdd}>
          Add a site or app
        </button>
      )}
    </div>
  );
}

function Disclosure({ title, sub, children, defaultOpen = false }: { title: string; sub: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="mt-4">
      <button type="button" className="flex min-h-10 w-full items-center gap-2 rounded-xl px-1 text-left text-sm font-medium text-stone-600 transition-colors duration-fast hover:text-ink" aria-expanded={open} onClick={() => setOpen((x) => !x)}>
        <svg className={`transition-transform duration-base ${open ? 'rotate-90' : ''}`} width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m6 4 4 4-4 4" />
        </svg>
        {title}
        <span className="font-normal text-stone-400">{sub}</span>
      </button>
      {open && <div className="mt-2 animate-fade">{children}</div>}
    </section>
  );
}

function Loading() {
  return (
    <div className="mx-auto mt-16 max-w-[760px] px-4 sm:mt-24" role="status" aria-busy="true">
      <span className="sr-only">Loading</span>
      <Skeleton className="mx-auto h-7 w-40 rounded-full" />
      <Skeleton className="mx-auto mt-8 h-14 w-full max-w-lg" />
      <Skeleton className="mx-auto mt-4 h-5 w-full max-w-md" />
      <Skeleton className="mt-12 h-72 w-full rounded-[28px]" />
    </div>
  );
}

/**
 * The setup, inside the shell: one prompt hands it to the coding agent, a pulse waits for the first visit, and the
 * steps are listed by who acts, each named by its outcome. "I'll finish later" goes to the Brief, whose setup line
 * keeps the place with the same count.
 */
export function GetStarted() {
  const viewer = isViewer();
  const setup = useSetupState({ enabled: !viewer, pollMs: POLL_MS });
  const sitesRes = useApi<Site[]>(viewer ? null : '/api/sites');
  const [adding, setAdding] = useState(false);
  const openId = useMemo(() => new URLSearchParams(window.location.search).get('step'), []);
  const state = setup.state;
  const announce = useAnnouncer(state?.steps);

  // The read-only login has nothing to set up.
  useEffect(() => {
    if (viewer) navigate('/');
  }, [viewer]);
  if (viewer) return null;

  const ctx: RowContext | null = state
    ? {
        origin: state.origin,
        sites: new Map((sitesRes.data ?? []).map((s) => [s.id, s])),
        firstSiteId: state.sites[0]?.id ?? null,
        showSite: state.sites.length > 1,
        sample: setup.sample,
      }
    : null;
  const first = state ? isFirstRun(state) : true;
  const live = state?.steps.filter(counts) ?? [];
  const done = live.filter((s) => s.status === 'done').length;
  const optional = state?.steps.filter((s) => s.status === 'off') ?? [];
  const locked = state?.steps.filter((s) => s.status === 'locked') ?? [];
  const left = state ? setupLine(state) : null;

  return (
    // Inside the shell (sidebar and top bar), like every other page: the logo and the theme live there.
    <div className="pb-24">

      <div className="sr-only" aria-live="polite">
        {announce}
      </div>

      {!state ? (
        setup.ready && !setup.error ? (
          <div className="mx-auto mt-24 max-w-md px-4 text-center">
            <p className="text-sm text-stone-500">This server does not report its setup yet. Update FounderData, then open this page again.</p>
            <button className="btn btn-pill mt-4 h-10" onClick={() => navigate('/')}>
              Open the Brief
            </button>
          </div>
        ) : setup.error ? (
          <div className="mx-auto mt-24 max-w-md px-4 text-center" role="alert">
            <p className="text-sm font-medium text-ink">Setup did not load.</p>
            <p className="mt-1 text-[13px] text-red-600">{setup.error}</p>
            <button className="btn btn-pill mt-4 h-10" onClick={setup.reload}>
              Try again
            </button>
          </div>
        ) : (
          <Loading />
        )
      ) : (
        <div className="mx-auto max-w-[760px] px-4 sm:px-6">
          <div className="pt-8 sm:pt-12">
            <p className="eyebrow">
              <span className="eyebrow-dot" aria-hidden="true" />
              {setup.sample && <StatusChip tone="info" dot={false} className="-ml-1.5">Sample</StatusChip>}
              {/* The Brief's setup line counts the same way (components/home/brief.ts setupLine), so the two never disagree. */}
              <span>{left ? `${left.left} required ${left.left === 1 ? 'step' : 'steps'} left${left.agent ? `, your agent can do ${left.agent === left.left ? (left.left === 1 ? 'it' : 'all of them') : left.agent}` : ''}` : 'Every required step is done'}</span>
            </p>
            {/* The site's large, light headline, with its one serif accent word (docs/DESIGN.md, Type). */}
            <h1 className="mt-5 max-w-[16ch] text-headline text-ink [text-wrap:balance]">
              {first ? (
                <>
                  Hand the setup to your <span className="font-serif font-normal italic tracking-[-0.03em]">agent</span>.
                </>
              ) : (
                <>
                  Your agent picks up where it <span className="font-serif font-normal italic tracking-[-0.03em]">stopped</span>.
                </>
              )}
            </h1>
            <p className="mt-5 max-w-[36rem] text-[17px] leading-[1.55] tracking-[-0.015em] text-stone-500 [text-wrap:pretty]">
              Paste one prompt into your coding agent. It installs the tracker and connects payments, then checks each step here. You sign in when it asks.
            </p>
            <p className="mt-5 inline-flex items-center gap-2 text-[13px] font-medium text-stone-600">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </svg>
              {/* The time for the required steps the count above names, so the two lines speak of the same steps. */}
              {estimateLine(requiredOpen(state).length ? requiredOpen(state) : state.steps)}
            </p>
          </div>

          <div className="mt-10 sm:mt-12">
            <PromptPanel prompt={setupPrompt(state)} />
          </div>

          <div className="mt-4">
            <Pulse state={state} onAdd={() => setAdding(true)} />
          </div>

          <div className="mt-14 flex items-end justify-between gap-4">
            <h2 className="text-[17px] font-semibold text-ink">The steps <span className="font-normal text-stone-400">{done} of {live.length} done</span></h2>
            <div className="w-32 pb-2 sm:w-48">
              <Progress done={done} total={live.length} label="Steps done" />
            </div>
          </div>

          {!state.sites.length && (
            <div className="card mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5">
              <StatusMark status="todo" />
              <div className="min-w-0 flex-1 basis-56">
                <div className="text-sm font-medium text-ink">Add your first site or app</div>
                <div className="text-[13px] text-stone-500">A domain or a bundle id. The prompt above asks your agent to do it too.</div>
              </div>
              <button type="button" className="btn-dark btn-pill h-10" onClick={() => setAdding(true)}>
                Add it here
              </button>
            </div>
          )}

          {byWho(state.steps).map((g) => (
            <section key={g.who} className="mt-8" aria-labelledby={`ob-who-${g.who}`}>
              <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-1">
                <h3 id={`ob-who-${g.who}`} className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-stone-100 text-stone-600" aria-hidden="true">
                    <WhoIcon who={g.who} size={13} />
                  </span>
                  {WHO_LABEL[g.who]}
                  <span className="font-normal text-stone-400">
                    {g.steps.filter((s) => s.status === 'done').length} of {g.steps.length}
                  </span>
                </h3>
                <p className="text-[13px] text-stone-500">{WHO_HINT[g.who]}</p>
              </div>
              <StepList steps={g.steps} ctx={ctx!} openId={openId} label={WHO_LABEL[g.who]} showWho={false} />
            </section>
          ))}

          {optional.length > 0 && (
            <Disclosure title="Optional" sub={`${optional.length} more`} defaultOpen={optional.some((s) => s.id === openId)}>
              <StepList steps={optional} ctx={ctx!} openId={openId} label="Optional steps" />
            </Disclosure>
          )}
          {locked.length > 0 && (
            <Disclosure title="With FounderData Pro" sub={`${locked.length} more`} defaultOpen={locked.some((s) => s.id === openId)}>
              <StepList steps={locked} ctx={ctx!} openId={openId} label="Steps that come with FounderData Pro" />
            </Disclosure>
          )}

          <div className="mt-14 flex flex-col items-start gap-3 border-t border-stone-200/60 pt-8 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[13px] text-stone-500">The Brief keeps your place.</p>
            <button type="button" className="btn btn-pill h-10" onClick={later}>
              I'll finish later
            </button>
          </div>
        </div>
      )}
      <AddSite
        open={adding}
        onClose={() => {
          setAdding(false);
          setup.reload();
        }}
      />
    </div>
  );
}
