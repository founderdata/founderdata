import { useState } from 'react';
import { BreakableWords } from './ui/Breakable';
import { toast } from './ui/Toast';

/**
 * A dark code block with a Copy button that confirms in place. Long lines wrap at a space; a word wider than the box wraps after a "/" or "_" (ui/Breakable). The
 * first line flows around the button, so a command reads to its end before you copy it.
 */
export function Code({ children }: { children: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="group relative">
      <code className="code whitespace-pre-wrap [overflow-wrap:break-word]">
        {/* Room for the button beside the first line only; the lines under it use the full width. */}
        <span className="float-right -mr-2 -mt-2 h-8 w-[76px] select-none" aria-hidden="true" />
        <BreakableWords text={children} />
      </code>
      <button
        className="absolute right-2 top-2 inline-flex h-7 items-center gap-1.5 rounded-lg bg-[#24262c] px-2 text-xs font-medium text-[#e8e8e6] shadow-[-8px_0_12px_4px_#141518] ring-1 ring-inset ring-[#ffffff14] transition-[background-color,transform] duration-fast hover:bg-[#2e3037] active:scale-95"
        onClick={() => {
          // The button says Copied only when the browser did copy. A page without https has no clipboard at all.
          const failed = () => toast('Copying did not work in this browser. Select the text and copy it.', 'error');
          if (!navigator.clipboard) return failed();
          navigator.clipboard.writeText(children).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }, failed);
        }}
        aria-label={copied ? 'Copied' : 'Copy code'}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" key={String(copied)} style={{ animation: 'fd-dot-in var(--dur-slow) var(--ease-out) both' }}>
          {copied ? <path d="m5 12.5 4.5 4.5L19 7.5" /> : <path d="M9 9h10v10H9zM5 15V5h10" />}
        </svg>
        <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
      </button>
    </div>
  );
}
