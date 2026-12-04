import { useRef, useState } from 'react';
import { useMenu } from './ui/menu';
import { navigate } from '../lib/nav';
import { api, isViewer } from '../lib/api';
import { useThemePref, type ThemePref } from '../lib/theme';
import { Check } from './ThemeToggle';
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
 * The account button: Notifications (where alerts go), Support and Log out. The sidebar holds it at its foot and opens
 * the menu upward (`up`); on a phone it sits in the top bar and adds the theme choice (`theme`), since the phone has
 * no sidebar. Every page is one click away in the sidebar or the bottom tabs, so the menu lists no pages.
 */
export function AccountMenu({
  onLogout = logout,
  up = false,
  align = 'right',
  theme = false,
}: {
  onLogout?: () => void;
  /** Open above the button (the sidebar's foot). */
  up?: boolean;
  align?: 'left' | 'right';
  /** List the theme choices too (the phone's top bar). */
  theme?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [support, setSupport] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const viewer = isViewer();
  const [pref, setPref] = useThemePref();
  // Arrow keys, Escape back to the button, a press outside closes (ui/menu.ts).
  const { close } = useMenu(open, setOpen, ref);
  const item = itemCls(false);
  const pick = (fn: () => void) => () => {
    close();
    fn();
  };
  const place = `${up ? 'bottom-full mb-1.5' : 'top-full mt-1.5'} ${align === 'left' ? 'left-0' : 'right-0'} ${up ? (align === 'left' ? 'origin-bottom-left' : 'origin-bottom-right') : align === 'left' ? 'origin-top-left' : 'origin-top-right'}`;
  return (
    <div className="relative flex" ref={ref}>
      <button className="btn h-10 w-10 rounded-full px-0 text-stone-500 hover:text-ink sm:h-9 sm:w-9" aria-label="Account" aria-haspopup="menu" aria-expanded={open} title="Account" onClick={() => setOpen((o) => !o)}>
        <PersonIcon />
      </button>
      {open && (
        <div role="menu" aria-label="Account" className={`menu pop-in absolute z-50 w-56 ${place}`}>
          {viewer && <MenuLabel>Read-only login</MenuLabel>}
          {!viewer && (
            <button role="menuitem" className={item} onClick={pick(() => navigate('/notifications'))}>
              Notifications
            </button>
          )}
          {showSupport && (
            <button role="menuitem" className={item} onClick={pick(() => setSupport(true))}>
              <span className="text-red-500">
                <HeartIcon size={14} filled />
              </span>
              Support FounderData
            </button>
          )}
          {theme && (
            <>
              <div className="menu-sep" role="separator" />
              <MenuLabel>Theme</MenuLabel>
              {THEMES.map((t) => (
                <button key={t.value} role="menuitemradio" aria-checked={pref === t.value} className={itemCls(pref === t.value)} onClick={pick(() => setPref(t.value))}>
                  {t.label}
                  {pref === t.value && <Check />}
                </button>
              ))}
            </>
          )}
          <div className="menu-sep" role="separator" />
          <button role="menuitem" className={item} onClick={pick(onLogout)}>
            Log out
          </button>
        </div>
      )}
      <SupportDialog open={support} onClose={() => setSupport(false)} />
    </div>
  );
}

const THEMES: { value: ThemePref; label: string }[] = [
  { value: 'system', label: 'Match the system' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];
