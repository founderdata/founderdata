import { useEffect, useRef, useState } from 'react';
import { navigate } from '../lib/nav';
import { api, isViewer } from '../lib/api';
import { isPro } from '../lib/pro';
import { HeartIcon, showSupport, SupportDialog } from './Support';
import { itemCls, MenuLabel } from './Toolbar';

function PersonIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="8.5" r="3.6" />
      <path d="M4.8 19.5c1.3-3.2 4-4.8 7.2-4.8s5.9 1.6 7.2 4.8" />
    </svg>
  );
}

/** Signs out everywhere in this tab: the session cookie goes, then every page and cache hears `ml:logout`. */
export async function logout() {
  try {
    await api('/api/auth/logout', { method: 'POST' });
  } finally {
    window.dispatchEvent(new Event('ml:logout'));
  }
}

/**
 * The person button at the right of every header: the deployment-wide pages (All sites, All apps, Dashboards, Mail,
 * Notifications), Support and Log out. A header that draws those pages itself from some width on passes that width as
 * `pagesFrom` (Home from md, the page bar from sm), so the menu leaves them out there; a site page and Settings have no
 * other way to them, so they list them at every width. `home` leaves out "All sites and apps" for a header that shows
 * that link at every width.
 */
export function AccountMenu({
  hasApps = true,
  pagesFrom,
  onLogout = logout,
  home = false,
  nav = false,
}: {
  hasApps?: boolean;
  pagesFrom?: 'sm' | 'md';
  onLogout?: () => void;
  home?: boolean;
  /** Inside the shared header (Header.tsx), whose nav lists the pages: the menu then keeps Notifications only. */
  nav?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [support, setSupport] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const viewer = isViewer();
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  const item = itemCls(false);
  const hideFrom = nav ? '' : pagesFrom === 'md' ? 'md:hidden' : pagesFrom === 'sm' ? 'sm:hidden' : '';
  const page = `${item} ${hideFrom}`;
  const pick = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };
  const pages = nav
    ? [...(!viewer ? [{ label: 'Notifications', to: '/notifications' }] : [])]
    : [
    ...(home ? [] : [{ label: 'All sites and apps', to: '/' }]),
    ...(hasApps ? [{ label: 'All apps', to: '/apps' }] : []),
    ...(isPro ? [{ label: 'Dashboards', to: '/dashboards' }] : []),
    ...(!viewer && isPro ? [{ label: 'Mail', to: '/mail' }] : []),
    ...(!viewer ? [{ label: 'Notifications', to: '/notifications' }] : []),
      ];
  return (
    <div className="relative" ref={ref}>
      <button className="btn h-10 w-10 rounded-full px-0 text-stone-500 hover:text-ink sm:h-9 sm:w-9" aria-label="Menu: pages and account" aria-haspopup="menu" aria-expanded={open} title="Pages and account" onClick={() => setOpen((o) => !o)}>
        <PersonIcon />
      </button>
      {open && (
        <div role="menu" className="pop pop-in absolute right-0 top-full z-40 mt-1.5 w-56 origin-top-right p-1">
          {viewer && <MenuLabel>Read-only login</MenuLabel>}
          {pages.map((p) => (
            <button key={p.to} role="menuitem" className={page} onClick={pick(() => navigate(p.to))}>
              {p.label}
            </button>
          ))}
          {showSupport && (
            <button role="menuitem" className={item} onClick={pick(() => setSupport(true))}>
              <span className="text-revenue">
                <HeartIcon size={14} filled />
              </span>
              Support FounderData
            </button>
          )}
          {(pages.length > 0 || showSupport) && <div className={`my-1 border-t border-stone-200/70 ${pagesFrom && !showSupport ? hideFrom : ''}`} role="separator" />}
          <button role="menuitem" className={item} onClick={pick(onLogout)}>
            Log out
          </button>
        </div>
      )}
      <SupportDialog open={support} onClose={() => setSupport(false)} />
    </div>
  );
}
