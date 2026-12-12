'use client';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { API, homeFor, Role, saveSession } from '@/lib/auth';
import { BOYS_HOSTELS, GIRLS_HOSTELS, HOSTELS, MESS_PAYMENT_LINKS, MESSES, MessName, messKey, messLabel, messSlug, parseSlug, readSelection, writeSelection } from '@/lib/pu';
import { Notice } from './ui';

type Mode = 'login' | 'signup';
type RoleChoice = 'STUDENT' | 'CONTRACTOR' | 'WARDEN';
type Collection = 'UPI_QR' | 'SBI_COLLECT' | 'OTHER_MANUAL' | 'GATEWAY_LATER';
const CUSTOM = '__custom__';
const LAST_SLUG = 'pu_last_slug';

const errText = (d: any, fallback: string) => (Array.isArray(d?.message) ? d.message.join(', ') : d?.message || fallback);

export default function AuthScreen({ initialMode }: { initialMode: Mode }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [role, setRole] = useState<RoleChoice>('STUDENT');
  const [hostel, setHostel] = useState<string>(HOSTELS[0]);
  const [mess, setMess] = useState<MessName>('Mess A');
  const [customSlug, setCustomSlug] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [method, setMethod] = useState<Collection>('UPI_QR');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<{ mess: { name: string; slug: string }; owner: { email: string } } | null>(null);

  useEffect(() => {
    const last = window.localStorage.getItem(LAST_SLUG);
    const parsed = parseSlug(last);
    if (parsed) { setHostel(parsed.hostel); setMess(parsed.mess); }
    else if (last) { setHostel(CUSTOM); setCustomSlug(last); }
    else { const s = readSelection(); if (s) { setHostel(s.hostel); setMess(s.mess); } }
  }, []);

  const isCustom = hostel === CUSTOM;
  const slug = isCustom ? customSlug.trim().toLowerCase() : messSlug(hostel, mess);
  const prettyName = isCustom ? '' : `${messLabel(hostel, mess)} – Panjab University`;
  const sbiLink = !isCustom ? MESS_PAYMENT_LINKS[messKey(hostel, mess)] : undefined;
  const switchMode = (m: Mode) => { setMode(m); setError(''); window.history.replaceState(null, '', m === 'login' ? '/login' : '/signup'); };

  async function login(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      if (role === 'WARDEN') {
        // Wardens belong to a hostel (not to one mess), so they have their own login endpoint.
        const hostelSlug = isCustom ? customSlug.trim().toLowerCase() : hostel.toLowerCase();
        const wr = await fetch(`${API}/warden/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hostelSlug, email: identifier.trim(), password }) });
        const wd = await wr.json();
        if (!wr.ok) throw new Error(errText(wd, 'Sign in failed'));
        saveSession(wd.accessToken, 'WARDEN', wd.user?.name);
        window.location.href = homeFor('WARDEN');
        return;
      }
      const response = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messSlug: slug, identifier, password }) });
      const data = await response.json();
      if (!response.ok) throw new Error(errText(data, 'Sign in failed'));
      const actual: Role = data.user?.role ?? '';
      if (role === 'STUDENT' && actual !== 'STUDENT') throw new Error('This is a mess staff account. Choose “Mess Contractor” in the role list to sign in.');
      if (role === 'CONTRACTOR' && actual === 'STUDENT') throw new Error('This is a student account. Choose “Student” in the role list to sign in.');
      saveSession(data.accessToken, actual, data.user?.name);
      window.localStorage.setItem(LAST_SLUG, slug);
      const p = parseSlug(slug); if (p) writeSelection(p);
      window.location.href = homeFor(actual);
    } catch (err) { setError(err instanceof Error ? err.message : 'Sign in failed'); }
    finally { setBusy(false); }
  }

  async function register(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setError('');
    const payload: Record<string, any> = Object.fromEntries(new FormData(e.currentTarget).entries());
    for (const k of Object.keys(payload)) if (typeof payload[k] === 'string' && !payload[k].trim()) delete payload[k]; // blank optional fields must be omitted, not sent as ""
    payload.collectionMethod = method;
    try {
      const response = await fetch(`${API}/auth/register-mess`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok) throw new Error(errText(result, 'Could not create your mess account'));
      window.localStorage.setItem(LAST_SLUG, result.mess?.slug ?? slug);
      setCreated(result);
    } catch (err) { setError(err instanceof Error ? err.message : 'Something went wrong'); }
    finally { setBusy(false); }
  }

  const workspace = (
    <>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="auth-hostel">Hostel</label>
          <select id="auth-hostel" value={hostel} onChange={e => setHostel(e.target.value)}>
            <optgroup label="Boys hostels">{BOYS_HOSTELS.map(h => <option key={h} value={h}>{h}</option>)}</optgroup>
            <optgroup label="Girls hostels">{GIRLS_HOSTELS.map(h => <option key={h} value={h}>{h}</option>)}</optgroup>
            <optgroup label="Other"><option value={CUSTOM}>Other workspace…</option></optgroup>
          </select>
        </div>
        {!isCustom && (
          <div className="field">
            <label htmlFor="auth-mess">Mess</label>
            <select id="auth-mess" value={mess} onChange={e => setMess(e.target.value as MessName)}>
              {MESSES.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
        )}
      </div>
      {isCustom && (
        <div className="field">
          <label htmlFor="auth-slug">Workspace URL name</label>
          <input id="auth-slug" required value={customSlug} onChange={e => setCustomSlug(e.target.value)} placeholder="pu-hostel-mess" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" autoCapitalize="none" />
          <small>For workspaces created before the hostel list was added. Lowercase letters, numbers and hyphens.</small>
        </div>
      )}
    </>
  );

  const hostelOnly = (
    <>
      <div className="field">
        <label htmlFor="auth-w-hostel">Hostel</label>
        <select id="auth-w-hostel" value={hostel} onChange={e => setHostel(e.target.value)}>
          <optgroup label="Boys hostels">{BOYS_HOSTELS.map(h => <option key={h} value={h}>{h}</option>)}</optgroup>
          <optgroup label="Girls hostels">{GIRLS_HOSTELS.map(h => <option key={h} value={h}>{h}</option>)}</optgroup>
          <optgroup label="Other"><option value={CUSTOM}>Other hostel…</option></optgroup>
        </select>
      </div>
      {isCustom && (
        <div className="field">
          <label htmlFor="auth-w-slug">Hostel URL name</label>
          <input id="auth-w-slug" required value={customSlug} onChange={e => setCustomSlug(e.target.value)} autoCapitalize="none" />
        </div>
      )}
    </>
  );

  const roleSelect = (
    <div className="field">
      <label htmlFor="auth-role">I am a</label>
      <select id="auth-role" value={role} onChange={e => { setRole(e.target.value as RoleChoice); setError(''); }}>
        <option value="STUDENT">Student</option>
        <option value="CONTRACTOR">Mess Contractor</option>
        <option value="WARDEN">Warden</option>
      </select>
    </div>
  );

  if (created) {
    return (
      <div className="card auth-card card-rule stack">
        <p className="eyebrow">Account created</p>
        <h2>Your workspace is ready</h2>
        <p>Your workspace for <b>{created.mess.name}</b> is ready.</p>
        <div className="notice notice-ok">Workspace URL name: <b>{created.mess.slug}</b><br />Owner login: <b>{created.owner.email}</b></div>
        <p className="muted">Next: sign in, add meal prices and import your student roster. Your payment collection details have been saved; payment gateway automation is not enabled yet.</p>
        <a className="btn btn-primary" href="/login">Continue to sign in</a>
      </div>
    );
  }

  return (
    <div className="card auth-card card-rule">
      <div className="auth-toggle" role="group" aria-label="Sign in or create account">
        <button type="button" aria-pressed={mode === 'login'} onClick={() => switchMode('login')}>Login</button>
        <button type="button" aria-pressed={mode === 'signup'} onClick={() => switchMode('signup')}>Sign up</button>
      </div>

      {mode === 'login' && (
        <form className="stack" onSubmit={login}>
          <div>
            <p className="eyebrow">Welcome back</p>
            <h2>Sign in to your mess</h2>
          </div>
          {roleSelect}
          {role === 'WARDEN' ? hostelOnly : workspace}
              <div className="field">
                <label htmlFor="auth-id">{role === 'STUDENT' ? 'Roll number or email' : 'Email'}</label>
                <input id="auth-id" required value={identifier} onChange={e => setIdentifier(e.target.value)} autoComplete="username" autoCapitalize="none" />
              </div>
              <div className="field">
                <label htmlFor="auth-pw">Password</label>
                <input id="auth-pw" required type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" />
                {role === 'STUDENT' && <small>Your mess contractor sets your first password. Ask for it at the mess counter.</small>}
                {role === 'WARDEN' && <small>Your hostel administration sets your warden password.</small>}
              </div>
              {error && <Notice tone="bad">{error}</Notice>}
              <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
      )}

      {mode === 'signup' && (
        <div className="stack">
          <div>
            <p className="eyebrow">New here?</p>
            <h2>Create your account</h2>
          </div>
          {roleSelect}
          {role !== 'CONTRACTOR' && (
            <>
              {role === 'STUDENT' ? (
                <Notice tone="info">Student accounts are created by your mess contractor from the official hostel list, so there is nothing to fill in here. Ask the contractor of your mess for your roll-number login and a temporary password, then sign in.</Notice>
              ) : (
                <Notice tone="info">Warden accounts are created by the university hostel administration for each hostel, so there is nothing to fill in here. Ask them for your login, then sign in as Warden.</Notice>
              )}
              <button type="button" className="btn btn-primary" onClick={() => switchMode('login')}>Go to sign in</button>
            </>
          )}
          {role === 'CONTRACTOR' && (
            <form className="stack" onSubmit={register}>
              <p className="muted">Set up your mess workspace and tell us how students currently pay. You can change this later.</p>
              {workspace}
              <div className="field">
                <label htmlFor="su-name">Mess / hostel name</label>
                <input id="su-name" name="messName" required minLength={2} maxLength={100} key={prettyName} defaultValue={prettyName} placeholder="PU Hostel Mess" />
              </div>
              <div className="field">
                <label htmlFor="su-slug">Workspace URL name</label>
                <input id="su-slug" name="messSlug" required readOnly value={slug} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" />
                <small>{isCustom ? 'Taken from the field above.' : 'Generated from your hostel and mess. Students and staff use it to sign in.'}</small>
              </div>
              <div className="form-grid">
                <div className="field"><label htmlFor="su-owner">Contractor / owner name</label><input id="su-owner" name="ownerName" required minLength={2} autoComplete="name" /></div>
                <div className="field"><label htmlFor="su-email">Email</label><input id="su-email" name="email" type="email" required autoComplete="email" /></div>
                <div className="field"><label htmlFor="su-phone">Phone (optional)</label><input id="su-phone" name="phone" type="tel" autoComplete="tel" /></div>
                <div className="field"><label htmlFor="su-pw">Password</label><input id="su-pw" name="password" type="password" required minLength={10} autoComplete="new-password" /><small>At least 10 characters.</small></div>
              </div>
              <hr className="sep" />
              <h3>How do students pay today?</h3>
              <p className="muted small">This records the collection method for your mess. We never connect a payment gateway or ask for banking passwords at signup.</p>
              <div className="field">
                <label htmlFor="su-method">Payment method</label>
                <select id="su-method" value={method} onChange={e => setMethod(e.target.value as Collection)}>
                  <option value="UPI_QR">UPI QR code</option>
                  <option value="SBI_COLLECT">SBI Collect – educational institution</option>
                  <option value="OTHER_MANUAL">Other / bank transfer / manual</option>
                  <option value="GATEWAY_LATER">Payment gateway (configure later)</option>
                </select>
              </div>
              {method === 'UPI_QR' && (
                <>
                  <div className="field"><label htmlFor="su-upi">UPI ID (optional)</label><input id="su-upi" name="upiId" placeholder="messname@upi" /></div>
                  <div className="field"><label htmlFor="su-qr">QR image URL (optional)</label><input id="su-qr" name="qrImageUrl" type="url" placeholder="https://…" /><small>File upload and QR hosting will arrive in a later step.</small></div>
                  <div className="field"><label htmlFor="su-ins1">Payment instructions (optional)</label><textarea id="su-ins1" name="paymentInstructions" rows={3} placeholder="Scan the QR and enter your roll number in the remarks." /></div>
                </>
              )}
              {method === 'SBI_COLLECT' && (
                <>
                  <div className="field"><label htmlFor="su-inst">Educational institution name</label><input id="su-inst" name="institutionName" defaultValue="Panjab University" placeholder="Exact institute name shown in SBI Collect" /></div>
                  <div className="field">
                    <label htmlFor="su-ins2">Instructions for students</label>
                    <textarea id="su-ins2" name="paymentInstructions" rows={4} placeholder="Open SBI Collect, choose State / Institution, select the institute and fee category, then enter your details." />
                    {sbiLink && <small>Students of this mess will see a “Pay via SBI Portal” button that opens {new URL(sbiLink).hostname}.</small>}
                  </div>
                </>
              )}
              {(method === 'OTHER_MANUAL' || method === 'GATEWAY_LATER') && (
                <div className="field"><label htmlFor="su-ins3">Payment instructions (optional)</label><textarea id="su-ins3" name="paymentInstructions" rows={4} placeholder="Describe the steps students should follow." /></div>
              )}
              {error && <Notice tone="bad">{error}</Notice>}
              <button className="btn btn-primary btn-block" disabled={busy || !slug}>{busy ? 'Creating account…' : 'Create mess account'}</button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
