import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Modal } from '../Modal';

interface Ask {
  id: number;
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
 * The app's own yes-or-no question, in place of the browser's built-in dialog: the message, a Cancel button and the action
 * button, red for something that cannot be undone (`tone: 'danger'`, the default). Escape, a click outside and Cancel
 * answer false. `action` names what the button does ("Delete", "Revoke key"); keep the message as the question.
 *
 * `if (!(await confirmDialog('Delete the funnel "Signup"?', { action: 'Delete' }))) return;`
 */
export function confirmDialog(message: string, { action = 'Delete', tone = 'danger' }: { action?: string; tone?: 'danger' | 'neutral' } = {}): Promise<boolean> {
  mount();
  return new Promise((done) => {
    const ask = { id: next++, message, action, tone, done };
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
    <Modal open={!!ask} onClose={() => settle(false)} width="max-w-md">
      {ask && (
        <div key={ask.id}>
          <p id={`fd-confirm-${ask.id}`} className="whitespace-pre-line text-[14px] leading-6 text-ink">
            {ask.message}
          </p>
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
