/**
 * The width of a site page (pages/Dashboard.tsx), shared by its header so the two line up. The column is 1240 px wide,
 * and from a 1680 px window up it grows to 1560 px, so a big monitor gets wider tables instead of empty margins.
 * index.html and the loading skeleton (components/ui/RouteFallback.tsx) draw the same frame before the page arrives.
 */
export const SITE_PAGE = 'mx-auto max-w-[1240px] px-3 pb-10 pt-4 sm:px-6 sm:pt-6 min-[1680px]:max-w-[1560px]';

/** The site header's contents (StickyBar `frame`): the page column minus its 24 px side padding. */
export const SITE_FRAME = 'max-w-[1192px] min-[1680px]:max-w-[1512px]';
