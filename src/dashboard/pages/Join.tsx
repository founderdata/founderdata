import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { navigate } from '../lib/nav';
import { AuthNotice, AuthShell, AuthSubmit, BrokenLinkGlyph, FormError, PasswordField, authErrorMessage } from '../components/ui/AuthShell';
import { Skeleton } from '../components/ui/Skeleton';

const MIN = 12;
/** An invite token is 64 hex characters (pro/worker/team.ts); a link cut short or mistyped is not one. */
const TOKEN = /^[0-9a-f]{64}$/;

/** The page an invite link opens: the person sets their own password and is signed in. */
export function Join({ token, onDone }: { token: string; onDone: () => void }) {
  const [invite, setInvite] = useState<{ name: string; role: string } | null>(null);
  const [gone, setGone] = useState(() => (TOKEN.test(token) ? '' : 'This link is cut short or mistyped.'));
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [tries, setTries] = useState(0);
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');

  useEffect(() => {
    if (!TOKEN.test(token)) return;
    api<{ name: string; role: string }>(`/api/auth/invite/${token}`).then(setInvite, (e) => setGone(e instanceof Error && e.message ? e.message : 'This invite was not found.'));
  }, [token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < MIN || state !== 'idle') return;
    setState('busy');
    setError('');
    try {
      await api(`/api/auth/invite/${token}`, { method: 'POST', json: { password } });
    } catch (err) {
      setError(authErrorMessage(err));
      setTries((t) => t + 1);
      setState('idle');
      return;
    }
    setState('done');
    onDone();
  }

  const left = MIN - password.length;
  if (gone) {
    return (
      <AuthShell>
        <AuthNotice
          icon={BrokenLinkGlyph}
          title="This invite no longer works"
          action={
            <button type="button" className="btn h-11 w-full text-sm" onClick={() => navigate('/')}>
              Go to sign in
            </button>
          }
        >
          <p>{gone}</p>
          <p className="mt-1">Ask the person who invited you for a new link.</p>
        </AuthNotice>
      </AuthShell>
    );
  }
  return (
    <AuthShell>
      <form onSubmit={submit} noValidate>
        {!invite ? (
          // The loaded form's shape: title, two lines, label, field, hint, button.
          <div role="status" aria-busy="true">
            <span className="sr-only">Loading your invite</span>
            <Skeleton className="h-[34px] w-36 rounded-full" />
            <Skeleton className="mt-2.5 h-4 w-full rounded-full" />
            <Skeleton className="mt-2 h-4 w-3/4 rounded-full" />
            <Skeleton className="mt-8 h-4 w-20 rounded-full" />
            <Skeleton className="mt-2 h-11 w-full rounded-field" />
            <Skeleton className="mt-3.5 h-3 w-28 rounded-full" />
            <Skeleton className="mt-6 h-11 w-full rounded-full" />
          </div>
        ) : (
          <div className="animate-fade">
            <h1 className="text-display text-ink">Hi {invite.name}</h1>
            <p className="mt-1.5 text-sm text-stone-500">
              Choose a password to join as {invite.role === 'owner' ? 'an owner' : 'a viewer'}. Next time, sign in with your name or email.
            </p>
            <label className="label mt-7" htmlFor="new-pw">
              Password
            </label>
            <PasswordField
              id="new-pw"
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
              autoFocus
              invalid={!!error}
              describedBy={error ? 'new-pw-hint join-error' : 'new-pw-hint'}
              disabled={state === 'done'}
            />
            {/* A bar that fills toward the 12-character minimum. */}
            <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-ink/[0.07]" aria-hidden="true">
              <div
                className={`h-full w-full origin-left rounded-full transition-[transform,background-color] duration-base ease-out ${left <= 0 ? 'bg-emerald-500' : 'bg-stone-400'}`}
                style={{ transform: `scaleX(${Math.min(1, password.length / MIN)})` }}
              />
            </div>
            <p id="new-pw-hint" className={`mt-1.5 text-xs ${left <= 0 ? 'text-emerald-700' : 'text-stone-500'}`} aria-live="polite">
              {password.length === 0 ? `At least ${MIN} characters.` : left > 0 ? `${left} more ${left === 1 ? 'character' : 'characters'}.` : 'Long enough.'}
            </p>
            {error && <FormError key={tries} id="join-error">{error}</FormError>}
            <AuthSubmit state={state} disabled={password.length < MIN} idle="Join" busy="Joining" done="Joined" />
          </div>
        )}
      </form>
    </AuthShell>
  );
}
