import { Fragment, type ReactNode } from 'react';

/**
 * The pieces of an identifier with a break chance after each "/", "_", ".", "?", "&" or "=", and after a "-" that
 * follows a letter or digit (so "build-in-public" may wrap, a "--mail" flag stays whole).
 */
export function breakParts(text: string): string[] {
  return text.split(/(?<=[/_.?&=]|\w-)(?=.)/);
}

/** A command-line flag ("--mail", "-y", "--"): browsers may break after its dashes, so it is kept on one line. */
const FLAG_RE = /^-+[\w=.-]*$/;

/**
 * An identifier (a path, a product id, a variant key, an env name) that may wrap after "/", "_", ".", "-", "?", "&"
 * or "=" (breakParts), never inside a word: "/Onboarding/Welcome" wraps as "/Onboarding/" and "Welcome". Use it for labels in
 * narrow cells; plain prose wraps at spaces anyway. In a command, a flag such as "--mail" never splits after its dashes.
 */
export function Breakable({ text }: { text: string }): ReactNode {
  const words = text.split(/(\s+)/);
  const flags = words.some((w) => FLAG_RE.test(w));
  const parts = breakParts(text);
  if (parts.length < 2 && !flags) return text;
  return words.map((w, n) =>
    FLAG_RE.test(w) ? (
      <span key={n} className="whitespace-nowrap">
        {w}
      </span>
    ) : (
      <Fragment key={n}>
        {breakParts(w).map((p, i) => (
          <Fragment key={i}>
            {i > 0 && <wbr />}
            {p}
          </Fragment>
        ))}
      </Fragment>
    ),
  );
}

/**
 * A command or a value to copy: lines break at a space only, so "CLOUDFLARE_API_TOKEN" and "scripts/wrangler.mjs"
 * stay whole. Each word is an inline block as wide as the box at most; a word wider than that still wraps inside
 * itself, after a "/", "_" or "." (Breakable). Spaces and line breaks stay as typed.
 */
export function BreakableWords({ text }: { text: string }): ReactNode {
  return text.split(/(\s+)/).map((w, i) =>
    i % 2 ? (
      w
    ) : w ? (
      <span key={i} className="inline-block max-w-full">
        <Breakable text={w} />
      </span>
    ) : null,
  );
}
