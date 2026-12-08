'use client';

import { FormEvent, useState } from 'react';

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

export default function LoginPage() {
  const [messSlug, setMessSlug] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const response = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messSlug, identifier, password }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Login failed');
      window.localStorage.setItem('messflow_access_token', data.accessToken);
      window.localStorage.setItem('messflow_user_role', data.user?.role ?? '');
      window.location.href = data.user?.role === 'STUDENT' ? '/student' : '/pricing';
    } catch (e) { setError(e instanceof Error ? e.message : 'Login failed'); }
    finally { setBusy(false); }
  }

  return <main className="roster-shell"><header className="roster-header"><a href="/">← MessFlow</a><span>Student / contractor sign in</span></header>
    <section className="roster-main" style={{maxWidth:560}}><div className="upload-card">
      <p className="eyebrow">MESSFLOW ACCOUNT</p><h1>Sign in</h1><p className="muted">Use the workspace URL name and registered email or student roll number.</p>
      <form onSubmit={submit} style={{display:'grid',gap:14,marginTop:22}}>
        <label>Mess workspace URL<input required value={messSlug} onChange={e=>setMessSlug(e.target.value)} placeholder="pu-hostel-mess"/></label>
        <label>Email or roll number<input required value={identifier} onChange={e=>setIdentifier(e.target.value)}/></label>
        <label>Password<input required type="password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
        {error && <p className="error-msg" role="alert">{error}</p>}
        <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div></section>
  </main>;
}
