'use client';

import { FormEvent, useState } from 'react';
import type { CSSProperties } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

type CollectionMethod = 'UPI_QR' | 'SBI_COLLECT' | 'OTHER_MANUAL' | 'GATEWAY_LATER';

export default function SignupPage() {
  const [method, setMethod] = useState<CollectionMethod>('UPI_QR');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<{ mess: { name: string; slug: string }; owner: { email: string } } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form.entries());
    payload.collectionMethod = method;
    try {
      const response = await fetch(`${API_URL}/auth/register-mess`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || 'Could not create your mess account');
      setCreated(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  if (created) return <main style={styles.page}><section style={styles.card}>
    <p style={styles.eyebrow}>MESSFLOW ACCOUNT</p><h1>Account created</h1>
    <p>Your workspace for <b>{created.mess.name}</b> is ready.</p>
    <div style={styles.notice}>Mess URL: <b>{created.mess.slug}</b><br/>Owner login: <b>{created.owner.email}</b></div>
    <p>Next: sign in, add meal prices and import your student roster. Your payment collection details have been saved; payment gateway automation is not enabled yet.</p>
    <a href="/" style={styles.button}>Return to MessFlow</a>
  </section></main>;

  return <main style={styles.page}>
    <section style={styles.card}>
      <p style={styles.eyebrow}>MESSFLOW · CONTRACTOR ONBOARDING</p>
      <h1>Create your mess account</h1>
      <p style={styles.muted}>Set up your mess workspace and tell us how students currently pay. You can change this later.</p>
      <form onSubmit={submit} style={styles.form}>
        <label>Mess / hostel name<input name="messName" required minLength={2} placeholder="PU Hostel Mess" style={styles.input}/></label>
        <label>Workspace URL name<input name="messSlug" required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" placeholder="pu-hostel-mess" style={styles.input}/><small>Lowercase letters, numbers and hyphens only.</small></label>
        <label>Contractor / owner name<input name="ownerName" required style={styles.input}/></label>
        <label>Email<input name="email" type="email" required style={styles.input}/></label>
        <label>Phone (optional)<input name="phone" type="tel" style={styles.input}/></label>
        <label>Password<input name="password" type="password" required minLength={10} style={styles.input}/><small>Use at least 10 characters.</small></label>
        <div style={styles.separator}/>
        <h2>How do students pay today?</h2>
        <p style={styles.muted}>This records the collection method for your mess. We are not connecting a payment gateway or collecting banking passwords at signup.</p>
        <label>Payment method<select value={method} onChange={e => setMethod(e.target.value as CollectionMethod)} style={styles.input}>
          <option value="UPI_QR">UPI QR code</option>
          <option value="SBI_COLLECT">SBI Collect – educational institution</option>
          <option value="OTHER_MANUAL">Other / bank transfer / manual</option>
          <option value="GATEWAY_LATER">Payment gateway (configure later)</option>
        </select></label>
        {method === 'UPI_QR' && <>
          <label>UPI ID (optional)<input name="upiId" placeholder="messname@upi" style={styles.input}/></label>
          <label>QR image URL (optional for now)<input name="qrImageUrl" type="url" placeholder="https://..." style={styles.input}/><small>File upload and QR hosting will be added in the next storage step.</small></label>
          <label>Payment instructions (optional)<textarea name="paymentInstructions" rows={3} placeholder="Scan the QR and enter your student roll number in remarks." style={styles.input}/></label>
        </>}
        {method === 'SBI_COLLECT' && <>
          <label>Educational institution name<input name="institutionName" placeholder="Select / enter the exact institute name" style={styles.input}/></label>
          <label>Instructions for students<textarea name="paymentInstructions" rows={4} placeholder="Open SBI Collect, choose State / Institution, select the educational institute and fee category, then enter the required student details." style={styles.input}/></label>
        </>}
        {(method === 'OTHER_MANUAL' || method === 'GATEWAY_LATER') && <label>Payment instructions (optional)<textarea name="paymentInstructions" rows={4} placeholder="Describe the payment steps students should follow." style={styles.input}/></label>}
        {error && <p role="alert" style={styles.error}>{error}</p>}
        <button disabled={busy} type="submit" style={styles.button}>{busy ? 'Creating account…' : 'Create mess account'}</button>
      </form>
    </section>
  </main>;
}

const styles: Record<string, CSSProperties> = {
  page: { minHeight: '100vh', background: '#f4f6f8', padding: '48px 18px', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', color: '#17212b' },
  card: { width: '100%', maxWidth: 620, background: '#fff', border: '1px solid #e2e8ee', borderRadius: 16, padding: 32, boxShadow: '0 12px 36px rgba(20,40,60,.06)' },
  eyebrow: { color: '#477a69', fontSize: 12, fontWeight: 700, letterSpacing: 1.2 },
  muted: { color: '#64748b', lineHeight: 1.55 },
  form: { display: 'grid', gap: 16, marginTop: 24 },
  input: { display: 'block', width: '100%', marginTop: 7, border: '1px solid #cbd5df', borderRadius: 8, padding: '11px 12px', font: 'inherit', background: '#fff', color: '#17212b', boxSizing: 'border-box' },
  separator: { borderTop: '1px solid #e5eaf0', margin: '8px 0' },
  notice: { background: '#f0f7f3', padding: 16, borderRadius: 10, lineHeight: 1.8, margin: '18px 0' },
  button: { display: 'inline-block', border: 0, borderRadius: 9, padding: '13px 18px', background: '#176b52', color: '#fff', fontWeight: 700, textAlign: 'center', textDecoration: 'none', cursor: 'pointer' },
  error: { color: '#b42318', background: '#fff1f0', padding: 12, borderRadius: 8 },
};
