import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Modal } from '../Modal';

interface Ask {
  id: number;
  title: string | null;
  message: string;
  action: string;
  tone: 'danger' | 'neutral';
  done: (ok: boolean) => void;
}

let current: Ask | null = null;
const queue: Ask[] = [];
let next = 1;
const listeners = new Set<(a: Ask | null) => void>();
let mounted = false;

function emit() {
  listeners.forEach((l) => l(current));
}

/** Mounts the dialog host the first time a question is asked, so no page has to render it (like the toasts). */
function mount() {
  if (mounted || typeof document === 'undefined') return;
  mounted = true;
  const host = document.createElement('div');
  host.id = 'fd-confirm';
  document.body.appendChild(host);
  createRoot(host).render(<ConfirmHost />);
}

function settle(ok: boolean) {
  const ask = current;
  if (!ask) return;
  current = queue.shift() ?? null;
  emit();
  ask.done(ok);
}

/**
 * Splits a message into the dialog's title and its text. The first question is the title: "Delete Signup? Its steps go
 * too." has the title "Delete Signup?" over "Its steps go too.". A message that ends in its question ("Two tests run on
 * these pages. Start anyway?") has that last sentence as the title and the rest as the text. A message with no question
 * has no title. Exported for the tests.
 */
export function splitQuestion(message: string): { title: string | null; body: string } {
  const text = message.trim();
  const at = text.indexOf('? ');
  if (at > 0) return { title: text.slice(0, at + 1), body: text.slice(at + 2).trim() };
  if (!text.endsWith('?')) return { title: null, body: text };
  const cut = Math.max(text.lastIndexOf('. '), text.lastIndexOf('\n'));
  return cut < 0 ? { title: text, body: '' } : { title: text.slice(cut + 1).trim(), body: text.slice(0, cut + 1).trim() };
}

/**
 * The app's own yes-or-no question, in place of the browser's built-in dialog: a short title, the message, a Cancel
 * button and the action button, red for something that cannot be undone (`tone: 'danger'`, the default). Escape, a
 * click outside and Cancel answer false. `action` names what the button does ("Delete", "Revoke key"). The question
 * up to its "?" becomes the title (splitQuestion), or pass `title` to word it yourself.
 *
 * `if (!(await confirmDialog('Delete the funnel "Signup"?', { action: 'Delete' }))) return;`
 */
export function confirmDialog(
  message: string,
  { action = 'Delete', tone = 'danger', title }: { action?: string; tone?: 'danger' | 'neutral'; title?: string } = {},
): Promise<boolean> {
  mount();
  const split = title ? { title, body: message } : splitQuestion(message);
  return new Promise((done) => {
    const ask = { id: next++, title: split.title, message: split.body, action, tone, done };
    if (current) queue.push(ask);
    else current = ask;
    emit();
  });
}

function ConfirmHost() {
  const [ask, setAsk] = useState<Ask | null>(current);
  useEffect(() => {
    listeners.add(setAsk);
    return () => void listeners.delete(setAsk);
  }, []);
  return (
    <Modal open={!!ask} onClose={() => settle(false)} width="max-w-md" center labelledBy={ask ? `fd-confirm-${ask.id}` : undefined}>
      {ask && (
        <div key={ask.id}>
          {ask.title ? (
            <>
              <h2 id={`fd-confirm-${ask.id}`} className="text-title text-ink [overflow-wrap:anywhere]">
                {ask.title}
              </h2>
              {ask.message && <p className="mt-2 whitespace-pre-line text-[14px] leading-6 text-stone-600">{ask.message}</p>}
            </>
          ) : (
            <p id={`fd-confirm-${ask.id}`} className="whitespace-pre-line text-[14px] leading-6 text-ink">
              {ask.message}
            </p>
          )}
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {/* A red action starts on Cancel, so a stray Enter does not delete anything. */}
            <button type="button" autoFocus={ask.tone === 'danger'} className="btn h-10 sm:h-9" onClick={() => settle(false)}>
              Cancel
            </button>
            <button
              type="button"
              autoFocus={ask.tone !== 'danger'}
              className={
                ask.tone === 'danger'
                  ? 'btn h-10 border-red-600 bg-red-600 text-[#fff] hover:border-red-700 hover:bg-red-700 dark:border-red-600 dark:bg-red-600 dark:hover:bg-red-700 sm:h-9'
                  : 'btn-dark h-10 sm:h-9'
              }
              onClick={() => settle(true)}
            >
              {ask.action}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
