'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge, Modal, Notice, PageHead, StatusBadge } from '@/components/ui';
import { API, getRole, getToken, money } from '@/lib/auth';
import './warden.css';

type Fine = { daysLate: number; automaticFine: number; adjustment: number; fine: number; frozen: boolean; totalAmount: number; amountDue: number };
type Latest = { id: string; status: string; amount: number; reference: string; createdAt: string; hasReceipt: boolean } | null;
type WBill = {
  id: string; periodYear: number; periodMonth: number; status: string; dueAt: string | null; overdue: boolean; fine: Fine; latestPayment: Latest;
  fineAdjustmentNote?: string | null;
  student: { id: string; name: string; rollNumber: string | null; roomNumber: string | null; phone: string | null };
  mess: { id: string; name: string; slug: string };
};
type Summary = { bills: number; paid: number; unpaid: number; overdue: number; billedAmount: number; collectedAmount: number; outstandingAmount: number; fineOutstanding: number; fineCollected: number };
type Policy = { graceDay: number; initialAmount: number; escalationAfterDays: number; escalationAmount: number; maxAmount: number | null };
type Me = { user: { id: string; name: string; email: string | null }; hostel: { id: string; name: string; slug: string; messes: { id: string; name: string; slug: string }[] } };

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const OPEN = ['ISSUED', 'PARTIALLY_PAID'];
const round2 = (n: number) => Math.round(n * 100) / 100;
const dueText = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const ordinal = (n: number) => n + (['th', 'st', 'nd', 'rd'][(n % 100 >> 3) ^ 1 && n % 10 < 4 ? n % 10 : 0] || 'th');

export default function WardenPage() {
  const now = new Date();
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [bills, setBills] = useState<WBill[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [year, setYear] = useState(String(now.getFullYear()));
  const [month, setMonth] = useState(String(now.getMonth() + 1));
  const [status, setStatus] = useState('');
  const [messId, setMessId] = useState('');
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [fineBill, setFineBill] = useState<WBill | null>(null);
  const [adj, setAdj] = useState('0');
  const [note, setNote] = useState('');
  const [fineError, setFineError] = useState('');
  const [saving, setSaving] = useState(false);

  const [receipt, setReceipt] = useState<{ url: string; type: string; title: string } | null>(null);
  const [policyDraft, setPolicyDraft] = useState({ graceDay: '15', initialAmount: '100', escalationAfterDays: '10', escalationAmount: '100', maxAmount: '' });

  const auth = () => ({ Authorization: 'Bearer ' + getToken() });
  const get = useCallback(async (path: string) => {
    const r = await fetch(API + path, { headers: auth() });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status === 401 ? 'Your session has expired. Please sign in again.' : Array.isArray(d.message) ? d.message.join(', ') : d.message || 'Request failed');
    return d;
  }, []);

  useEffect(() => {
    if (!getToken() || getRole() !== 'WARDEN') { window.location.replace('/login'); return; }
    setReady(true);
  }, []);
  useEffect(() => { const t = setTimeout(() => setDebouncedQ(q.trim()), 300); return () => clearTimeout(t); }, [q]);

  const query = useMemo(() => {
    const p = new URLSearchParams();
    if (year) p.set('year', year);
    if (month) p.set('month', month);
    if (status) p.set('status', status);
    if (messId) p.set('messId', messId);
    if (debouncedQ) p.set('q', debouncedQ);
    return p.toString();
  }, [year, month, status, messId, debouncedQ]);

  const loadBills = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [b, s] = await Promise.all([get('/warden/bills?' + query), get('/warden/summary?' + query)]);
      setBills(b); setSummary(s);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load bills'); }
    finally { setLoading(false); }
  }, [get, query]);

  useEffect(() => {
    if (!ready) return;
    get('/warden/me').then(setMe).catch(e => setError(e.message));
    get('/warden/fine-policy').then((p: Policy) => {
      setPolicy(p);
      setPolicyDraft({ graceDay: String(p.graceDay), initialAmount: String(p.initialAmount), escalationAfterDays: String(p.escalationAfterDays), escalationAmount: String(p.escalationAmount), maxAmount: p.maxAmount === null ? '' : String(p.maxAmount) });
    }).catch(e => setError(e.message));
  }, [ready, get]);
  useEffect(() => { if (ready) void loadBills(); }, [ready, loadBills]);

  // ---- fine adjustment ----
  function openFine(b: WBill) { setFineBill(b); setAdj(String(b.fine.adjustment)); setNote(b.fineAdjustmentNote ?? ''); setFineError(''); }
  const adjNumber = Number(adj);
  const adjValid = adj.trim() !== '' && Number.isFinite(adjNumber) && Math.abs(adjNumber) <= 100000;
  const previewFine = fineBill && adjValid ? Math.max(0, round2(fineBill.fine.automaticFine + adjNumber)) : null;
  async function saveFine() {
    if (!fineBill || !adjValid) return;
    setSaving(true); setFineError('');
    try {
      const r = await fetch(`${API}/warden/bills/${fineBill.id}/fine`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', ...auth() }, body: JSON.stringify({ adjustment: round2(adjNumber), note: note.trim() || undefined }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(Array.isArray(d.message) ? d.message.join(', ') : d.message || 'Could not update the fine');
      setMessage(`Fine updated for ${fineBill.student.name}. The student has been notified.`);
      setFineBill(null); await loadBills();
    } catch (e) { setFineError(e instanceof Error ? e.message : 'Could not update the fine'); }
    finally { setSaving(false); }
  }

  // ---- receipts (private files need the auth header, so fetch as a blob) ----
  async function viewReceipt(b: WBill) {
    if (!b.latestPayment) return;
    setError('');
    try {
      const r = await fetch(`${API}/payments/receipts/${b.latestPayment.id}`, { headers: auth() });
      if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d.message || 'Could not open the receipt'); }
      const blob = await r.blob();
      setReceipt({ url: URL.createObjectURL(blob), type: blob.type, title: `${b.student.name} · ${MONTHS[b.periodMonth - 1]} ${b.periodYear}` });
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not open the receipt'); }
  }
  const closeReceipt = useCallback(() => { setReceipt(r => { if (r) URL.revokeObjectURL(r.url); return null; }); }, []);

  // ---- fine policy ----
  const pd = { graceDay: Number(policyDraft.graceDay), initialAmount: Number(policyDraft.initialAmount), escalationAfterDays: Number(policyDraft.escalationAfterDays), escalationAmount: Number(policyDraft.escalationAmount), maxAmount: policyDraft.maxAmount.trim() === '' ? null : Number(policyDraft.maxAmount) };
  const policyValid = Number.isInteger(pd.graceDay) && pd.graceDay >= 1 && pd.graceDay <= 28 && pd.initialAmount >= 0 && Number.isInteger(pd.escalationAfterDays) && pd.escalationAfterDays >= 1 && pd.escalationAfterDays <= 365 && pd.escalationAmount >= 0 && (pd.maxAmount === null || pd.maxAmount >= 0);
  async function savePolicy() {
    if (!policyValid) return;
    setSaving(true); setError(''); setMessage('');
    try {
      const r = await fetch(`${API}/warden/fine-policy`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...auth() }, body: JSON.stringify(pd) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(Array.isArray(d.message) ? d.message.join(', ') : d.message || 'Could not save the fine policy');
      setPolicy(d); setMessage('Fine policy saved. Every unpaid bill in this hostel now follows it.'); await loadBills();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save the fine policy'); }
    finally { setSaving(false); }
  }

  function exportCsv() {
    const esc = (v: unknown) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const rows = [['Student', 'Roll no.', 'Room', 'Mess', 'Period', 'Bill', 'Fine', 'Amount due', 'Status', 'Overdue', 'Due date', 'Payment', 'Reference']];
    for (const b of bills) rows.push([b.student.name, b.student.rollNumber ?? '', b.student.roomNumber ?? '', b.mess.name, `${MONTHS[b.periodMonth - 1]} ${b.periodYear}`, String(b.fine.totalAmount), String(b.fine.fine), String(b.fine.amountDue), b.status, b.overdue ? 'Yes' : 'No', b.dueAt ? b.dueAt.slice(0, 10) : '', b.latestPayment?.status ?? '', b.latestPayment?.reference ?? '']);
    const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map(r => r.map(esc).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `${me?.hostel.slug ?? 'hostel'}-bills-${year || 'all'}-${month || 'all'}.csv`; a.click(); URL.revokeObjectURL(url);
  }

  if (!ready) return <main className="container page" aria-busy="true" />;

  const stat: [string, string, string][] = summary ? [
    ['Bills', String(summary.bills), `${summary.paid} paid · ${summary.unpaid} unpaid`],
    ['Overdue', String(summary.overdue), 'Past the due date, unpaid'],
    ['Billed', money(summary.billedAmount), 'Bills including fines'],
    ['Collected', money(summary.collectedAmount), 'Fully paid bills'],
    ['Outstanding', money(summary.outstandingAmount), 'Unpaid, with fines today'],
    ['Fines outstanding', money(summary.fineOutstanding), `${money(summary.fineCollected)} collected`],
  ] : [];

  return (
    <main className="container page">
      <PageHead eyebrow="Warden" title={me ? me.hostel.name : 'Hostel overview'} lede={me ? <>Every mess bill in your hostel. Late fines are calculated automatically; you can raise or reduce them for a single bill. Signed in as {me.user.name}.</> : 'Loading your hostel…'}
        action={me ? <div className="row">{me.hostel.messes.map(m => <Badge key={m.id} tone="info">{m.name}</Badge>)}</div> : undefined} />
      {error && <div style={{ marginBottom: 14 }}><Notice tone="bad">{error} {/session/i.test(error) && <a href="/login">Sign in</a>}</Notice></div>}
      {message && <div style={{ marginBottom: 14 }}><Notice tone="ok">{message}</Notice></div>}

      <section className="grid grid-sm" aria-label="Summary" style={{ marginBottom: 18 }}>
        {stat.map(([label, value, note]) => <div className="card stat" key={label}><span className="stat-label">{label}</span><span className="stat-value" style={{ fontSize: '1.6rem' }}>{value}</span><span className="stat-note">{note}</span></div>)}
      </section>

      <section className="card stack-sm" aria-label="Filters">
        <div className="form-grid">
          <div className="field"><label htmlFor="wf-month">Month</label><select id="wf-month" value={month} onChange={e => setMonth(e.target.value)}><option value="">All months</option>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></div>
          <div className="field"><label htmlFor="wf-year">Year</label><input id="wf-year" type="number" min="2000" max="2100" value={year} onChange={e => setYear(e.target.value)} placeholder="All" /></div>
          <div className="field"><label htmlFor="wf-mess">Mess</label><select id="wf-mess" value={messId} onChange={e => setMessId(e.target.value)}><option value="">Both messes</option>{me?.hostel.messes.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
          <div className="field"><label htmlFor="wf-status">Status</label><select id="wf-status" value={status} onChange={e => setStatus(e.target.value)}><option value="">All</option><option value="ISSUED">Issued (unpaid)</option><option value="PARTIALLY_PAID">Part paid</option><option value="PAID">Paid</option><option value="OVERDUE">Overdue</option><option value="VOID">Void</option></select></div>
          <div className="field"><label htmlFor="wf-q">Student</label><input id="wf-q" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Name, roll no. or room" /></div>
        </div>
        <div className="row row-between">
          <span className="small muted" aria-live="polite">{loading ? 'Loading…' : `${bills.length} bill(s)${bills.length === 500 ? ' (showing the first 500; narrow the filters)' : ''}`}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={exportCsv} disabled={!bills.length}>Download CSV</button>
        </div>
      </section>

      <section style={{ marginTop: 16 }} aria-label="Bills">
        {bills.length ? <div className="table-wrap"><table>
          <thead><tr><th>Student</th><th>Mess</th><th>Month</th><th className="td-num">Bill</th><th className="td-num">Fine</th><th className="td-num">Amount due</th><th>Status</th><th>Payment</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{bills.map(b => {
            const open = OPEN.includes(b.status);
            return (
              <tr key={b.id}>
                <td><b>{b.student.name}</b><small>{[b.student.rollNumber, b.student.roomNumber ? 'Room ' + b.student.roomNumber : null].filter(Boolean).join(' · ') || '—'}</small></td>
                <td>{b.mess.name}</td>
                <td>{MONTHS[b.periodMonth - 1].slice(0, 3)} {b.periodYear}<small>Due {dueText(b.dueAt)}</small></td>
                <td className="td-num">{money(b.fine.totalAmount)}</td>
                <td className="td-num">{money(b.fine.fine)}<small>{b.fine.frozen ? 'frozen at payment' : b.fine.daysLate ? `${b.fine.daysLate} day(s) late` : 'not late'}{b.fine.adjustment ? ` · ${b.fine.adjustment > 0 ? '+' : '−'}${money(Math.abs(b.fine.adjustment))} by warden` : ''}</small></td>
                <td className="td-num"><b>{money(b.fine.amountDue)}</b></td>
                <td><StatusBadge status={b.status} />{b.overdue && <> <Badge tone="bad">Overdue</Badge></>}</td>
                <td>{b.latestPayment ? <><StatusBadge status={b.latestPayment.status} /><small>Ref {b.latestPayment.reference}</small>{b.latestPayment.hasReceipt ? <button className="link-btn small" onClick={() => viewReceipt(b)}>View receipt</button> : <small>No receipt</small>}</> : <span className="muted">—</span>}</td>
                <td>{open ? <button className="btn btn-ghost btn-sm" onClick={() => openFine(b)}>Adjust fine</button> : null}</td>
              </tr>
            );
          })}</tbody>
        </table></div> : <p className="empty">{loading ? 'Loading bills…' : 'No bills match these filters. Bills appear after a contractor issues them.'}</p>}
      </section>

      <section className="card stack-sm" style={{ marginTop: 22 }} aria-label="Fine policy">
        <div className="card-head"><div><h2>Late-fine policy</h2><p className="muted">Applies to every mess in {me?.hostel.name ?? 'your hostel'}. Changes apply to all unpaid bills straight away; fines on paid bills stay frozen.</p></div></div>
        <div className="form-grid">
          <div className="field"><label htmlFor="fp-day">Due on day of month</label><input id="fp-day" type="number" min="1" max="28" value={policyDraft.graceDay} onChange={e => setPolicyDraft({ ...policyDraft, graceDay: e.target.value })} /><small>Bill must be paid by the end of this day.</small></div>
          <div className="field"><label htmlFor="fp-init">First fine (₹)</label><input id="fp-init" type="number" min="0" step="0.01" value={policyDraft.initialAmount} onChange={e => setPolicyDraft({ ...policyDraft, initialAmount: e.target.value })} /></div>
          <div className="field"><label htmlFor="fp-every">Increase every (days)</label><input id="fp-every" type="number" min="1" max="365" value={policyDraft.escalationAfterDays} onChange={e => setPolicyDraft({ ...policyDraft, escalationAfterDays: e.target.value })} /></div>
          <div className="field"><label htmlFor="fp-step">Increase by (₹)</label><input id="fp-step" type="number" min="0" step="0.01" value={policyDraft.escalationAmount} onChange={e => setPolicyDraft({ ...policyDraft, escalationAmount: e.target.value })} /></div>
          <div className="field"><label htmlFor="fp-max">Maximum fine (₹, optional)</label><input id="fp-max" type="number" min="0" step="0.01" value={policyDraft.maxAmount} onChange={e => setPolicyDraft({ ...policyDraft, maxAmount: e.target.value })} placeholder="No limit" /></div>
        </div>
        {policyValid && <p className="small muted">Due on the {ordinal(pd.graceDay)}. Late fine {money(pd.initialAmount)} for the first {pd.escalationAfterDays} late day(s), then +{money(pd.escalationAmount)} every {pd.escalationAfterDays} days{pd.maxAmount !== null ? `, capped at ${money(pd.maxAmount)}` : ''}.</p>}
        <div><button className="btn btn-primary" disabled={saving || !policyValid} onClick={savePolicy}>{saving ? 'Saving…' : 'Save fine policy'}</button>{policy && <span className="small muted" style={{ marginLeft: 12 }}>Current: due {ordinal(policy.graceDay)}, {money(policy.initialAmount)} + {money(policy.escalationAmount)} per {policy.escalationAfterDays} days</span>}</div>
      </section>

      <Modal open={!!fineBill} title="Adjust late fine" onClose={() => setFineBill(null)} footer={<>
        <button type="button" className="btn btn-ghost" onClick={() => setFineBill(null)}>Cancel</button>
        <button type="button" className="btn btn-primary" disabled={saving || !adjValid} onClick={saveFine}>{saving ? 'Saving…' : 'Save adjustment'}</button>
      </>}>
        {fineBill && <>
          <p><b>{fineBill.student.name}</b> · {fineBill.mess.name} · {MONTHS[fineBill.periodMonth - 1]} {fineBill.periodYear}</p>
          <dl className="kv"><dt>Bill</dt><dd>{money(fineBill.fine.totalAmount)}</dd><dt>Automatic fine ({fineBill.fine.daysLate} day(s) late)</dt><dd>{money(fineBill.fine.automaticFine)}</dd><dt>Your adjustment now</dt><dd>{money(fineBill.fine.adjustment)}</dd></dl>
          <div className="field"><label htmlFor="fa-adj">Adjustment (₹)</label><input id="fa-adj" type="number" step="0.01" value={adj} onChange={e => setAdj(e.target.value)} /><small>Positive raises the fine, negative reduces it. This replaces any earlier adjustment; the total fine never goes below ₹0.</small></div>
          <div className="fine-quick">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAdj(String(round2((adjValid ? adjNumber : 0) + 100)))}>+ ₹100</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAdj(String(round2((adjValid ? adjNumber : 0) - 100)))}>− ₹100</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAdj(String(-fineBill.fine.automaticFine))}>Waive fine</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAdj('0')}>Back to automatic</button>
          </div>
          <div className="field"><label htmlFor="fa-note">Reason (optional)</label><textarea id="fa-note" rows={2} maxLength={300} value={note} onChange={e => setNote(e.target.value)} placeholder="Shown in the audit log" /></div>
          {previewFine !== null && <p className="notice notice-info">New fine: <b>{money(previewFine)}</b> · student will pay <b>{money(fineBill.fine.totalAmount + previewFine)}</b></p>}
          {!adjValid && <Notice tone="bad">Enter a number between −100000 and 100000.</Notice>}
          {fineError && <Notice tone="bad">{fineError}</Notice>}
        </>}
      </Modal>

      <Modal open={!!receipt} wide title={receipt ? `Receipt · ${receipt.title}` : 'Receipt'} onClose={closeReceipt} footer={<button type="button" className="btn btn-primary" onClick={closeReceipt}>Close</button>}>
        {receipt && (receipt.type.startsWith('image/')
          ? // eslint-disable-next-line @next/next/no-img-element
            <img className="receipt-img" src={receipt.url} alt={`Payment receipt for ${receipt.title}`} />
          : <iframe className="receipt-frame" src={receipt.url} title={`Payment receipt for ${receipt.title}`} />)}
      </Modal>
    </main>
  );
}
