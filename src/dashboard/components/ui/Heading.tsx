import { createContext, useContext, type HTMLAttributes, type ReactNode } from 'react';

/**
 * The heading level of a card's title. Most pages have one h1 (the page) and cards right under it, so a card title is
 * an h2. A page that puts its cards under h2 sections of its own (Settings: one h2 per group) wraps them in
 * `<CardLevel value={3}>`, and their titles become h3. Screen readers list the headings as an outline, and axe's
 * heading-order rule fails a page that skips a level.
 */
const Level = createContext<2 | 3>(2);

export function CardLevel({ value, children }: { value: 2 | 3; children: ReactNode }) {
  return <Level.Provider value={value}>{children}</Level.Provider>;
}

/** A card's title: h2, or h3 inside `<CardLevel value={3}>`. */
export function CardTitle(props: HTMLAttributes<HTMLHeadingElement>) {
  const Tag = useContext(Level) === 3 ? 'h3' : 'h2';
  return <Tag {...props} />;
}

/** A heading inside a card, one level under its title: h3, or h4 inside `<CardLevel value={3}>`. */
export function CardSubtitle(props: HTMLAttributes<HTMLHeadingElement>) {
  const Tag = useContext(Level) === 3 ? 'h4' : 'h3';
  return <Tag {...props} />;
}
