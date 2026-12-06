import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Shell } from './components/shell/Shell';
import { RouteFallback, type FallbackKind } from './components/ui/RouteFallback';
import { CONTENT_ID } from './components/ui/StickyBar';
import { api, setRole } from './lib/api';
import { clearCache } from './lib/cache';
import { checkSession, isPublicPath } from './lib/boot';
import { afterRoute, navigate } from './lib/nav';
import { Pages, Palette } from './lib/pages';
import { warmWhenIdle } from './lib/prefetch';
import { RouteBoundary } from './lib/RouteBoundary';
import { isAppPath, kindOf, matchRoute, type Route } from './lib/routes';
import { pageTitle } from './lib/title';

// Pages import navigate from here, so it stays exported from App; it lives in lib/nav.ts.
export { navigate };

/**
 * The portfolio Plan (decision 6 of the redesign's fix round): FounderData Pro's page at /plan, through the slot
 * `planPage` (lib/pages.ts Pages.Plan), and the Pro card in core. Matched here rather than in lib/routes.ts, so the
 * router's other users (the lens row, the prefetcher) see it as a page of its own without a route of their own.
 */
const isPlanPath = (path: string) => /^\/plan\/?$/.test(path);

function usePath() {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const on = () => setPath(window.location.pathname);
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  return path;
}

export function App() {
  const path = usePath();
  const [auth, setAuth] = useState<boolean | null>(null);
  // True once a teammate has an account: the login screen then asks for a name or email.
  const [team, setTeam] = useState(false);
  const signedIn = useRef(false);

  // The role decides which controls the pages show (setRole, isViewer in lib/api.ts).
  const check = () =>
    checkSession().then(
      (r) => {
        setRole(r.role ?? 'admin');
        setTeam(!!r.team);
        signedIn.current = r.loggedIn;
        setAuth(r.loggedIn);
      },
      () => setAuth(false),
    );

  useEffect(() => {
    // A share or invite link needs no session, so it asks nothing.
    if (!isPublicPath(window.location.pathname)) check();
    const out = () => {
      setAuth(false);
      // /api/auth/me names `team` only to a signed-out caller. A tab that was signed in kept the answer it got then, so
      // its sign-in form had no "Name or email" field and a teammate could not sign in after a logout. Ask again once.
      if (!signedIn.current) return;
      signedIn.current = false;
      api<{ team?: boolean }>('/api/auth/me').then(
        (r) => setTeam(!!r.team),
        () => undefined,
      );
    };
    window.addEventListener('ml:logout', out);
    return () => window.removeEventListener('ml:logout', out);
  }, []);

  // The tab's title for pages that are not about one site; a site page sets its own once it knows the site's name
  // (useTitle). A layout effect, so it runs before the page's own title effect and never overwrites it.
  const title = shellTitle(matchRoute(path), auth, path);
  useLayoutEffect(() => {
    if (title) document.title = title;
  }, [title]);

  // A new page starts at the top; back and forward return to where you were.
  useLayoutEffect(() => {
    // /drop-off opens Drop-off and /overview the Overview (lib/routes.ts); the address bar then shows the page's own address.
    if (/^\/site\/[\w-]+\/drop-off\/?$/.test(path)) window.history.replaceState(window.history.state, '', `${path.replace(/drop-off\/?$/, 'dropoff')}${window.location.search}`);
    if (/^\/site\/[\w-]+\/overview\/?$/.test(path)) window.history.replaceState(window.history.state, '', `${path.replace(/\/overview\/?$/, '')}${window.location.search}`);
    afterRoute();
  }, [path]);
  useEffect(() => {
    if (auth) warmWhenIdle(window.location.pathname);
  }, [auth]);
  // A signed-in address no page has (a typo, a docs link, /mail for a viewer) opens Home, so the address says so too
  // instead of keeping the typo in the bar. Under /site/<id>/ the page itself says "no page at this address".
  useLayoutEffect(() => {
    if (!auth || isAppPath(path) || isPlanPath(path)) return;
    window.history.replaceState(window.history.state, '', `/${window.location.search}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, [auth, path]);

  // A share link needs no login (src/worker/share.ts). Whatever follows /share/ goes to the page: one that is not a
  // token (a cut-off paste, `a.b`) gets the same "does not work" card as a revoked link, with no request.
  const share = /^\/share\/(.*?)\/*$/.exec(path);
  if (share) return <Page kind="share"><Pages.SharePage token={share[1]} /></Page>;
  // An invite link: the person picks a password (pro/worker/team.ts). Same for a token that is not 64 hex characters.
  const join = /^\/join\/(.*?)\/*$/.exec(path);
  if (join) return <Page kind="plain"><Pages.Join token={join[1]} onDone={() => { navigate('/'); check(); }} /></Page>;
  // The skeleton of the page being opened holds the screen until the session check answers.
  const route = matchRoute(path);
  // The sidebar's frame holds its place too, so the page does not jump sideways when the session check answers.
  if (auth === null)
    return kindOf(route) === 'plain' ? (
      <RouteFallback kind="plain" />
    ) : (
      <Shell path={path} skeleton>
        <RouteFallback kind={kindOf(route)} />
      </Shell>
    );
  if (!auth)
    return (
      <Page kind="login">
        <Pages.Login
          onLogin={() => {
            // Answers and requests from before the login were made without a session (a 401, or one on its way to
            // being one): drop them, so the page that opens next asks again with the session.
            clearCache();
            return check();
          }}
          team={team}
        />
      </Page>
    );
  const page = (
    <Page kind={kindOf(route)}>
      <Routes path={path} />
    </Page>
  );
  return (
    <>
      <SkipLink />
      {/* Every signed-in page sits in the shell, Get started too. */}
      <Shell path={path}>{page}</Shell>
      <PaletteHost />
    </>
  );
}

/**
 * The first Tab stop on every signed-in page: it moves focus past the sidebar and the top bar (ask bar, period, the
 * lens row) to the page's content. Hidden until it has focus.
 */
function SkipLink() {
  return (
    <a
      href={`#${CONTENT_ID}`}
      className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[90] focus:rounded-[10px] focus:bg-ink focus:px-3.5 focus:py-2.5 focus:text-[13px] focus:font-medium focus:text-white focus:shadow-overlay"
      onClick={(e) => {
        // Focus moves without touching the address: a #hash would mean a Settings card to the Settings page.
        e.preventDefault();
        const to = document.getElementById(CONTENT_ID) ?? document.querySelector<HTMLElement>('main');
        if (!to) return;
        if (!to.hasAttribute('tabindex')) to.setAttribute('tabindex', '-1');
        to.focus();
      }}
    >
      Skip to content
    </a>
  );
}

/** Every page sits in the one `main` landmark; the pages' own wrappers are plain elements. */
function Page({ kind, children }: { kind: FallbackKind; children: ReactNode }) {
  const path = usePath();
  return (
    <main>
      <RouteBoundary path={path}>
        <Suspense fallback={<RouteFallback kind={kind} />}>{children}</Suspense>
      </RouteBoundary>
    </main>
  );
}

function Routes({ path }: { path: string }) {
  if (isPlanPath(path)) return <Pages.Plan />;
  const route = matchRoute(path);
  switch (route.page) {
    case 'apps':
      return <Pages.Apps />;
    case 'mail':
      return <Pages.Mail />;
    case 'needsYou':
      return <Pages.NeedsYou />;
    case 'dashboards':
      return <Pages.Dashboards id={route.id} />;
    case 'notifications':
      return <Pages.Notifications />;
    case 'live':
      return <Pages.Live />;
    case 'getStarted':
      return <Pages.GetStarted />;
    // Keyed by site: useApi keeps the last answer while a new URL loads, which suits a period change and would show one
    // site's numbers under another site's name on a site switch.
    case 'settings':
      return <Pages.Settings key={route.siteId} siteId={route.siteId} />;
    case 'dashboard':
      return <Pages.Dashboard key={route.siteId} siteId={route.siteId} view={route.view} />;
    // An address under a site that no section has: the site's header and section row stay, the page says so.
    case 'notFound':
      return <Pages.Dashboard key={route.siteId} siteId={route.siteId} view={null} />;
    default:
      return <Pages.Home />;
  }
}

// The palette opens with the keyboard or the top bar's ask-or-jump bar. The shell listens for both and loads the
// palette on the first one, so the shortcut answers at once and the palette's code downloads only for people who use it.
function PaletteOpened({ typed }: { typed: () => string }) {
  // The palette listens for this event once it has mounted; the keystroke that loaded it is already gone. Effects of
  // a child run before its parent's, so the listener exists by the time this fires. It carries what was typed while
  // the palette's code loaded, so the first letters of a search are not lost.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('fd:palette', { detail: typed() }));
  }, [typed]);
  return <Palette />;
}

function PaletteHost() {
  const [wanted, setWanted] = useState(false);
  const wantedRef = useRef(false);
  // Keys typed between the shortcut and the palette's first render: null once the palette has taken them.
  const buffer = useRef<string | null>('');
  const typed = useCallback(() => {
    const text = buffer.current ?? '';
    buffer.current = null;
    return text;
  }, []);
  useEffect(() => {
    const want = () => {
      wantedRef.current = true;
      setWanted(true);
    };
    const key = (e: KeyboardEvent) => {
      if (wantedRef.current) {
        if (buffer.current === null || e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.key.length === 1) buffer.current += e.key;
        else if (e.key === 'Backspace') buffer.current = buffer.current.slice(0, -1);
        else return;
        e.preventDefault();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        want();
      }
    };
    const show = () => !wantedRef.current && want();
    window.addEventListener('keydown', key);
    window.addEventListener('fd:palette', show);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('fd:palette', show);
    };
  }, []);
  if (!wanted) return null;
  return (
    <Suspense fallback={null}>
      <PaletteOpened typed={typed} />
    </Suspense>
  );
}

/** The tab title of a page the shell can name by itself, or null when the page names itself (a site page, a share link). */
function shellTitle(route: Route, auth: boolean | null, path: string): string | null {
  if (/^\/share\//.test(path)) return null;
  if (/^\/join\//.test(path)) return pageTitle('Join');
  if (auth === false) return pageTitle('Log in');
  if (isPlanPath(path)) return pageTitle('Plan');
  switch (route.page) {
    case 'home':
      return pageTitle('Brief');
    case 'apps':
      return pageTitle('All apps');
    case 'mail':
      return pageTitle('Inbox');
    case 'needsYou':
      return pageTitle('Needs you');
    case 'dashboards':
      return pageTitle('Views');
    case 'notifications':
      return pageTitle('Notifications');
    case 'live':
      return pageTitle('Live');
    case 'getStarted':
      return pageTitle('Get started');
    default:
      return null;
  }
}
