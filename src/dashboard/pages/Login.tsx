import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { AuthShell, AuthSubmit, FormError, PasswordField, authErrorMessage } from '../components/ui/AuthShell';

export function Login({ onLogin, team }: { onLogin: () => void | Promise<unknown>; team: boolean }) {
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [tries, setTries] = useState(0);
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!password || state !== 'idle') return;
    setState('busy');
    setError('');
    try {
      await api('/api/auth/login', { method: 'POST', json: { password, ...(login.trim() ? { login } : {}) } });
    } catch (err) {
      setError(authErrorMessage(err));
      setTries((t) => t + 1);
      setState('idle');
      return;
    }
    // Signed in: the button holds a check until the app replaces this screen, instead of flipping back to "Sign in".
    setState('done');
    await Promise.resolve(onLogin()).catch(() => undefined);
    // Still here after the session check (it failed): give the form back rather than a check that leads nowhere.
    if (alive.current) setTimeout(() => alive.current && setState('idle'), 1200);
  }

  return (
    <AuthShell footer="Self-hosted analytics for your websites, apps and revenue.">
      <form onSubmit={submit} noValidate>
        <h1 className="text-[28px] font-[540] leading-[34px] tracking-[-0.035em] text-ink">Welcome back</h1>
        <p className="mt-1.5 text-sm text-stone-500">Sign in to see which visits brought in revenue.</p>
        {team && (
          <>
            <label className="label mt-7" htmlFor="login">
              Name or email
            </label>
            <input
              id="login"
              className="input h-11 text-[15px] sm:text-sm"
              value={login}
              onChange={(e) => setLogin(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              disabled={state === 'done'}
              aria-describedby="login-hint"
            />
            <p id="login-hint" className="mt-1.5 text-xs text-stone-500">
              Leave it empty to use the shared owner or viewer password.
            </p>
          </>
        )}
        <label className={`label ${team ? 'mt-5' : 'mt-7'}`} htmlFor="pw">
          Password
        </label>
        <PasswordField
          id="pw"
          value={password}
          onChange={setPassword}
          autoFocus={!team}
          autoComplete="current-password"
          invalid={!!error}
          describedBy={error ? 'login-error' : undefined}
          disabled={state === 'done'}
        />
        {error && <FormError key={tries} id="login-error">{error}</FormError>}
        <AuthSubmit state={state} disabled={!password} idle="Sign in" busy="Signing in" done="Signed in" />
      </form>
    </AuthShell>
  );
}
