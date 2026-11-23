import { Fragment, type ReactNode } from 'react';

/**
 * The pieces of an identifier with a break chance after each "/", "_", ".", "?", "&" or "=", and after a "-" that
 * follows a letter or digit (so "build-in-public" may wrap, a "--mail" flag stays whole).
 */
export function breakParts(text: string): string[] {
  return text.split(/(?<=[/_.?&=]|\w-)(?=.)/);
}

/**
 * An identifier (a path, a product id, a variant key, an env name) that may wrap after "/", "_", ".", "-", "?", "&"
 * or "=" (breakParts), never inside a word: "/Onboarding/Welcome" wraps as "/Onboarding/" and "Welcome". Use it for labels in
 * narrow cells; plain prose wraps at spaces anyway.
 */
export function Breakable({ text }: { text: string }): ReactNode {
  const parts = breakParts(text);
  if (parts.length < 2) return text;
  return parts.map((p, i) => (
    <Fragment key={i}>
      {i > 0 && <wbr />}
      {p}
    </Fragment>
  ));
}
