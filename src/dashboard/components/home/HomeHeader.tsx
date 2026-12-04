import { Header } from '../Header';

/**
 * The Brief's header: the shared top bar (Header.tsx). The shell draws the one period control there for the Brief and
 * keeps it in `?period=`, so the Brief passes no controls of its own and reads the period from the URL.
 */
export function HomeHeader({ onLogout }: { onLogout: () => void }) {
  return <Header onLogout={onLogout} />;
}
