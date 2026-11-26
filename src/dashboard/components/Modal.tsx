import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Open dialogs, the newest last. Only the newest answers Escape and Tab, so a confirm over a dialog closes alone. */
const stack: object[] = [];

/**
 * A dialog over a blurred page. It springs in (320 ms), keeps Tab inside itself, closes on Escape or a click outside,
 * and gives focus back to whatever opened it. A field with autoFocus inside keeps its focus; otherwise the dialog
 * itself takes it, so the first Tab lands on the first control.
 *
 * It renders into `document.body`: a card that animates with a CSS transform would otherwise become the containing
 * block of the fixed overlay and clip the dialog to the card.
 */
export function Modal({
  open,
  onClose,
  children,
  width = 'max-w-2xl',
  title,
  center = false,
  labelledBy,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  width?: string;
  title?: ReactNode;
  /** In the middle of the window, for a short dialog (a yes-or-no question). By default a dialog opens near the top. */
  center?: boolean;
  /** The id of a heading inside `children` that names the dialog, when it has no `title`. */
  labelledBy?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const close = useRef(onClose);
  close.current = onClose;
  // What had focus before the dialog opened, read during render: by the time effects run, an autoFocus field inside
  // has taken it.
  const opener = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  if (open && !wasOpen.current) opener.current = document.activeElement as HTMLElement | null;
  wasOpen.current = open;

  useEffect(() => {
    if (!open) return;
    const back = opener.current;
    const box = panel.current;
    const me = {};
    stack.push(me);
    if (box && !box.contains(document.activeElement)) box.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== me) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        close.current();
        return;
      }
      if (e.key !== 'Tab' || !box) return;
      const items = Array.from(box.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (!items.length) return e.preventDefault();
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    // Hold the page still without the scrollbar's width making it jump sideways.
    const gap = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (gap) document.body.style.paddingRight = `${gap}px`;
    return () => {
      window.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(me), 1);
      if (!stack.length) {
        document.body.style.overflow = '';
        document.body.style.paddingRight = '';
      }
      if (back && document.contains(back)) back.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div
      className={`fixed inset-0 z-50 flex justify-center overflow-y-auto bg-stone-900/25 p-4 backdrop-blur-[6px] dark:bg-black/60 sm:p-10 ${center ? 'items-center' : 'items-start'}`}
      style={{ animation: 'fd-fade var(--dur-base) var(--ease-out) both' }}
      // preventDefault keeps the press from moving focus to the page: it would land after the close and undo the
      // focus return to the opener (the default action of a mousedown on a non-focusable area is to blur).
      onMouseDown={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : labelledBy}
        tabIndex={-1}
        className={`card w-full ${width} p-0 shadow-overlay outline-none ${center ? '' : 'sm:mt-[4vh]'}`}
        style={{ animation: 'fd-dialog-in var(--dur-slower) var(--ease-spring) both' }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {title && (
          <div className="flex items-center justify-between gap-4 px-6 pb-2 pt-5">
            <div id={titleId} className="text-title">
              {title}
            </div>
            <button
              className="btn-ghost btn-icon btn-sm -mr-2 text-stone-400"
              onClick={onClose}
              aria-label="Close"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        )}
        {/* A dialog is 80 px narrower than the phone screen: a table label inside it may take 40 % of the screen, not 60 %
            (site/primitives Row), so a label and two number columns fit without scrolling sideways. */}
        <div className={title ? 'px-6 pb-6 pt-3' : 'p-6'} style={{ ['--fd-label-max' as string]: '40vw' }}>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
