import { legendItems } from './summary';

/**
 * The key under a globe, the same words on the Brief's Live card and on /live: blue for people (bright for online now,
 * dim for the window's places), teal for purchases, gray for trials and sign-ups. `placesText` names the window of the
 * dim dots ("in 24 hours"); null leaves that entry out (the live page's Now).
 */
export function GlobeLegend({ placesText, className = '' }: { placesText: string | null; className?: string }) {
  return (
    <ul className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-stone-500 ${className}`} aria-label="Globe legend">
      {legendItems(placesText).map((item) => (
        <li key={item.key} className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <Swatch kind={item.key} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

function Swatch({ kind }: { kind: 'online' | 'places' | 'purchase' | 'signup' }) {
  if (kind === 'online')
    return (
      <span className="relative inline-flex h-2.5 w-2.5 items-center justify-center" aria-hidden="true">
        <span className="absolute inset-0 rounded-full bg-visitors/25" />
        <span className="h-1.5 w-1.5 rounded-full bg-visitors" />
      </span>
    );
  if (kind === 'places') return <span className="h-2 w-2 rounded-full bg-visitors/45" aria-hidden="true" />;
  if (kind === 'purchase') return <span className="h-2 w-2 rounded-full bg-revenue" aria-hidden="true" />;
  return <span className="h-1.5 w-1.5 rounded-full bg-stone-400" aria-hidden="true" />;
}
