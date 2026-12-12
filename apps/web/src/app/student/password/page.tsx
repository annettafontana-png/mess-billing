'use client';
import { FormEvent, useEffect, useState } from 'react';
import { Notice, PageHead } from '@/components/ui';
import { API, getRole, getToken } from '@/lib/auth';

export default function StudentPasswordPage() {
  const [ready, setReady] = useState(false);
  const [forced, setForced] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!getToken() || getRole() !== 'STUDENT') { window.location.replace('/login'); return; }
    fetch(API + '/student-portal/me', { headers: { Authorization: 'Bearer ' + getToken() } })
      .then(r => (r.ok ? r.json() : null))
      .then(me => { setForced(!!me?.mustChangePassword); setReady(true); })
      .catch(() => setReady(true));
  }, []);

  const tooShort = next.length > 0 && next.length < 8;
  const mismatch = again.length > 0 && next !== again;
  const same = next.length > 0 && next === current;
  const valid = current.length > 0 && next.length >= 8 && next === again && next !== current;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setBusy(true); setError('');
    try {
      const r = await fetch(API + '/auth/change-password', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + getToken() }, body: JSON.stringify({ currentPassword: current, newPassword: next }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(Array.isArray(d.message) ? d.message.join(', ') : d.message || 'Could not change your password');
      setDone(true);
      setTimeout(() => window.location.replace('/student'), 1500);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not change your password'); }
    finally { setBusy(false); }
  }

  if (!ready) return <main className="container page" aria-busy="true" />;
  return (
    <main className="container page">
      <div className="page-narrow">
        <PageHead eyebrow="Student" title={forced ? 'Choose a new password' : 'Change password'} lede={forced ? 'For your security, set your own password before you continue. Until now your registered mobile number has been your password.' : 'Pick a password only you know.'} />
        {done ? <Notice tone="ok">Password changed. Taking you to your dashboard…</Notice> : (
          <form className="card card-rule stack" onSubmit={submit}>
            <div className="field">
              <label htmlFor="pw-cur">Current password</label>
              <input id="pw-cur" type="password" required value={current} onChange={e => setCurrent(e.target.value)} autoComplete="current-password" />
              {forced && <small>First time? Enter the mobile number registered with your hostel, with no spaces.</small>}
            </div>
            <div className="field">
              <label htmlFor="pw-new">New password</label>
              <input id="pw-new" type="password" required minLength={8} value={next} onChange={e => setNext(e.target.value)} autoComplete="new-password" aria-invalid={tooShort || same} />
              <small>At least 8 characters. Your phone number cannot be your password.</small>
              {tooShort && <small style={{ color: 'var(--bad)' }}>Use at least 8 characters.</small>}
              {same && <small style={{ color: 'var(--bad)' }}>The new password must be different from the current one.</small>}
            </div>
            <div className="field">
              <label htmlFor="pw-again">Confirm new password</label>
              <input id="pw-again" type="password" required value={again} onChange={e => setAgain(e.target.value)} autoComplete="new-password" aria-invalid={mismatch} />
              {mismatch && <small style={{ color: 'var(--bad)' }}>The two passwords do not match.</small>}
            </div>
            {error && <Notice tone="bad">{error}</Notice>}
            <div className="row">
              <button className="btn btn-primary" disabled={busy || !valid}>{busy ? 'Saving…' : 'Save new password'}</button>
              {!forced && <a className="btn btn-ghost" href="/student">Cancel</a>}
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
