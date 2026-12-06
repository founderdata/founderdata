import type { ReactNode } from 'react';

/**
 * The shell's 18 px line icons (1.8 px stroke, round caps), drawn in currentColor. Pro's sidebar entries (Plan, Inbox,
 * Views) use the ones here too, so every row of the sidebar has the same weight.
 */
const Svg = ({ children, size = 18 }: { children: ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

/** Brief: a page with a headline and two lines. */
export const BriefIcon = ({ size }: { size?: number }) => (
  <Svg size={size}>
    <rect x="4" y="3.5" width="16" height="17" rx="3" />
    <path d="M8 8.5h8M8 12.5h8M8 16.5h5" />
  </Svg>
);
/** Products: four tiles. */
export const ProductsIcon = ({ size }: { size?: number }) => (
  <Svg size={size}>
    <rect x="4" y="4" width="6.5" height="6.5" rx="1.8" />
    <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8" />
    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8" />
  </Svg>
);
/** Live: a globe with its equator and one meridian. */
export const LiveIcon = ({ size }: { size?: number }) => (
  <Svg size={size}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M3.5 12h17M12 3.5c2.4 2.3 3.6 5.1 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.1-3.6-8.5s1.2-6.2 3.6-8.5Z" />
  </Svg>
);
/** Plan (Pro): a checklist. */
export const PlanIcon = ({ size }: { size?: number }) => (
  <Svg size={size}>
    <path d="m4.5 7 1.8 1.8L9.5 5.5M4.5 15l1.8 1.8 3.2-3.3M13 7.5h6.5M13 15.5h6.5" />
  </Svg>
);
/** Inbox (Pro): a tray. */
export const InboxIcon = ({ size }: { size?: number }) => (
  <Svg size={size}>
    <path d="M4 13.5 6.3 6a2 2 0 0 1 1.9-1.5h7.6A2 2 0 0 1 17.7 6l2.3 7.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-4.5Z" />
    <path d="M4 13.5h4.5l1.2 2h4.6l1.2-2H20" />
  </Svg>
);
/** A view (Pro dashboards): a chart in a frame. */
export const ViewIcon = ({ size }: { size?: number }) => (
  <Svg size={size}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
    <path d="M7.5 15.5v-3M12 15.5v-6M16.5 15.5v-4" />
  </Svg>
);
export const SettingsIcon = ({ size }: { size?: number }) => (
  <Svg size={size}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 14.6a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z" />
  </Svg>
);
export const PlusIcon = ({ size = 16 }: { size?: number }) => (
  <Svg size={size}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);
/** The sidebar toggle: a panel with its left column. */
export const SidebarIcon = ({ size }: { size?: number }) => (
  <Svg size={size}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
    <path d="M9.5 4.5v15" />
  </Svg>
);
/** The ask-or-jump bar: a magnifier. */
export const AskIcon = ({ size = 16 }: { size?: number }) => (
  <Svg size={size}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4-4" />
  </Svg>
);
