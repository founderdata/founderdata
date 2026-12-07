import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { useProducts } from './data';
import { PhoneTabs } from './PhoneTabs';
import { Sidebar } from './Sidebar';
import { useSidebar } from './state';

// Add product is the existing Add site flow. Its code loads on the first click, not with the shell.
const AddSite = lazy(() => import('../AddSite').then((m) => ({ default: m.AddSite })));

/**
 * The signed-in frame around every page (docs/DESIGN.md, "Shell"): the sidebar from 768 px up, the bottom tabs below,
 * and the content column beside them. `.fd-shell` sets --fd-side, the sidebar's width, which the content's left
 * padding and the top bar's full-bleed backing read. `skeleton` draws the frame alone while the session check runs.
 */
export function Shell({ path, children, skeleton = false }: { path: string; children: ReactNode; skeleton?: boolean }) {
  const { rail, toggle } = useSidebar();
  const [adding, setAdding] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [added, setAdded] = useState(0);
  const products = useProducts(path, added, !skeleton);
  const addingNow = useRef(adding);
  addingNow.current = adding;
  // Add site opens the new product when it closes after adding one: the page changes, the dialog goes, the list reloads.
  useEffect(() => {
    setSheet(false);
    if (!addingNow.current) return;
    setAdding(false);
    setAdded((n) => n + 1);
  }, [path]);
  const props = { path, rows: skeleton ? null : products.rows, needs: skeleton ? null : products.needs, online: skeleton ? null : products.online, siteId: products.siteId, settingsSite: products.settingsSite };
  return (
    <div className="fd-shell">
      <Sidebar {...props} collapsed={rail} onToggle={toggle} onAdd={() => setAdding(true)} skeleton={skeleton} />
      <div className="fd-shell-main">{children}</div>
      {!skeleton && <PhoneTabs {...props} sheet={sheet} setSheet={setSheet} onAdd={() => setAdding(true)} />}
      {adding && (
        <Suspense fallback={null}>
          <AddSite open onClose={() => setAdding(false)} />
        </Suspense>
      )}
    </div>
  );
}
