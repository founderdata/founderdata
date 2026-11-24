import type { ReactNode } from 'react';
import { Header } from '../Header';
import { ProSlot } from '../ProSlot';

/**
 * The header of All apps, Dashboards, Mail, Notifications and Needs you: the shared bar (Header.tsx), with `children`
 * (a period control) in its controls slot. `current` marks the nav entry; Notifications has none (it sits in the
 * account menu), so it marks nothing.
 */
export function PageBar({ current, children }: { current: 'apps' | 'notifications' | 'mail' | 'dashboards' | 'needsYou'; children?: ReactNode }) {
  return <Header current={current === 'notifications' ? null : current} controls={children} />;
}

/**
 * Needs you's link (FounderData Pro). Its code arrives a moment after the bar, so until then the bar holds a plain
 * "Needs you" of the same size in its place, and the links after it do not move when it lands.
 */
export function NeedsYouSlot({ className, current = false }: { className: string; current?: boolean }) {
  return (
    <ProSlot
      name="needsYouLink"
      current={current}
      className={className}
      loading={
        <span className={`${className} gap-1.5`} aria-hidden="true">
          Needs you
        </span>
      }
    />
  );
}
