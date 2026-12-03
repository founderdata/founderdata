import type { CSSProperties, ReactNode } from 'react';

/**
 * Wipes a chart in from the left once, when it mounts with its data (640 ms). Wrap the Recharts container or an inline
 * <svg>. Only the chart's own svg is clipped while it plays, so tooltips are never cut, and a data refresh does not
 * replay it. Reduced motion shows the chart at once. Mount it with the data, not with the skeleton.
 */
export function ChartReveal({ children, className = '', delay = 0, style }: { children: ReactNode; className?: string; delay?: number; style?: CSSProperties }) {
  return (
    <div className={`fd-draw ${className}`} style={delay ? { ...style, ['--fd-delay' as string]: `${delay}ms` } : style}>
      {children}
    </div>
  );
}
