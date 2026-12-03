/**
 * The page column every page shares: Home, a site page, Settings and the account pages (Mail, Needs you,
 * Notifications, Dashboards, All apps). It is 1240 px wide with a 16 px gutter on a phone and 24 px from sm up, and
 * from a 1680 px window up it grows to 1560 px, so a big monitor gets wider tables instead of empty margins. One
 * column means the logo and the first card stay in place when you move between pages.
 * index.html and the loading skeleton (components/ui/RouteFallback.tsx) draw the same frame before the page arrives.
 */
export const PAGE_COLUMN = 'mx-auto max-w-[1240px] px-4 sm:px-6 min-[1680px]:max-w-[1560px]';

/** A site page (pages/Dashboard.tsx): the page column with its bottom space. The shared header (ui/AppBar) sits at its top edge. */
export const SITE_PAGE = `${PAGE_COLUMN} pb-10`;

/** An account page or Home: the page column. The shared header (ui/AppBar) sits at its top edge, so the bar starts at y 0 on every page. */
export const ACCOUNT_PAGE = `${PAGE_COLUMN} pb-16`;

/**
 * Every page header's contents (StickyBar `frame`, with `pad` PAGE_PAD): the page column minus its 24 px side
 * padding, so the header's logo sits right above the page's first card.
 */
export const SITE_FRAME = 'max-w-[1192px] min-[1680px]:max-w-[1512px]';
export const PAGE_PAD = 'px-4 sm:px-6';
