import type { ReactNode } from 'react';
import { AccountMenu, logout } from './AccountMenu';
import { ThemeToggle } from './ThemeToggle';
import { SearchButton } from './Toolbar';
import { AppBar, type NavKey } from './ui/AppBar';

/**
 * The header of every signed-in page: the shared bar (ui/AppBar) with the real right cluster, Search, Theme and the
 * account menu, in that order. Pages pass their own controls through the slots; docs/DESIGN.md, "Header".
 */
export function Header({
  controls,
  context,
  tabs,
  aside,
  current,
  onLogout = logout,
}: {
  controls?: ReactNode;
  context?: ReactNode;
  tabs?: ReactNode;
  aside?: ReactNode;
  current?: NavKey | null;
  onLogout?: () => void;
}) {
  return (
    <AppBar
      current={current}
      controls={controls}
      context={context}
      tabs={tabs}
      aside={aside}
      right={
        <>
          <SearchButton wideFrom="never" />
          <ThemeToggle />
          <AccountMenu onLogout={onLogout} nav />
        </>
      }
    />
  );
}
