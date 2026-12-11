'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge, Notice, PageHead, StatusBadge } from '@/components/ui';
import { money } from '@/lib/auth';
import { paymentLinkFor, parseSlug } from '@/lib/pu';

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';
const MEAL: Record<string, string> = { BREAKFAST: 'Breakfast', LUNCH: 'Lunch', DINNER: 'Dinner' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dayKey = (v: string) => String(v).slice(0, 10);
const pretty = (key: string) => new Date(key + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const mealCost = (m: any) => Number(m.basePrice) + (m.addOns || []).reduce((s: number, a: any) => s + Number(a.lineTotal ?? Number(a.unitPrice) * Number(a.quantity)), 0);
const canDisputeMeal = (m: any) => m.status === 'CONFIRMED' && Date.now() <= new Date(m.serviceDate).getTime() + 8 * 86400000;
type Tab = 'attendance' | 'bill' | 'disputes' | 'alerts';

export default function StudentPage() {
  const [me, setMe] = useState<any>(null), [meals, setMeals] = useState<any[]>([]), [bills, setBills] = useState<any[]>([]), [disputes, setDisputes] = useState<any[]>([]);
  const [error, setError] = useState(''), [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>('attendance'), [view, setView] = useState<'list' | 'calendar'>('list');
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear()), [month, setMonth] = useState(now.getMonth() + 1), [pickedDay, setPickedDay] = useState('');
  const [dDate, setDDate] = useState(''), [dMeal, setDMeal] = useState('LUNCH'), [dReason, setDReason] = useState('');
  const [alertsOn, setAlertsOn] = useState(false), [permission, setPermission] = useState<string>('default');

  const headers = () => ({ Authorization: 'Bearer ' + (typeof window !== 'undefined' ? localStorage.getItem('messflow_access_token') || '' : '') });
  const load = useCallback(async () => {
    const rs = await Promise.all(['me', 'meals', 'bills'].map(x => fetch(API + '/student-portal/' + x, { headers: headers() })));
    const ds = await Promise.all(rs.map(r => r.json()));
    if (rs.some(r => !r.ok)) throw new Error('Please sign in with your student account.');
    setMe(ds[0]); setMeals(ds[1]); setBills(ds[2]);
    const dr = await fetch(API + '/disputes', { headers: headers() }); const dd = await dr.json();
    if (!dr.ok) throw new Error(dd.message || 'Could not load disputes');
    setDisputes(dd);
  }, []);
  useEffect(() => { load().catch(e => setError(e.message)); }, [load]);
  useEffect(() => {
    setAlertsOn(localStorage.getItem('pu_alerts_on') === '1');
    if ('Notification' in window) setPermission(Notification.permission);
  }, []);

  const place = parseSlug(me?.mess?.slug);
  const placeLabel = place ? `${place.hostel} · ${place.mess}` : me?.mess?.name;
  const payLink = place ? paymentLinkFor(place.hostel, place.mess) : null;
  const prefix = `${year}-${String(month).padStart(2, '0')}`;
  const monthMeals = useMemo(() => meals.filter(m => dayKey(m.serviceDate).startsWith(prefix)), [meals, prefix]);
  const days = useMemo(() => {
    const g = new Map<string, any[]>();
    for (const m of monthMeals) { const k = dayKey(m.serviceDate); g.set(k, [...(g.get(k) || []), m]); }
    return [...g.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [monthMeals]);
  const dayTotal = (list: any[]) => list.filter(m => m.status !== 'VOIDED').reduce((s, m) => s + mealCost(m), 0);
  const monthTotal = dayTotal(monthMeals);
  const mealCount = monthMeals.filter(m => m.status !== 'VOIDED' && m.mealTaken !== false).length;
  const shift = (d: number) => { const t = new Date(year, month - 1 + d, 1); setYear(t.getFullYear()); setMonth(t.getMonth() + 1); setPickedDay(''); };
  const disputeFor = (id: string) => disputes.find(d => d.mealEntryId === id);

  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevBill = bills.find(b => b.periodYear === prev.getFullYear() && b.periodMonth === prev.getMonth() + 1) || null;
  const otherBills = bills.filter(b => b !== prevBill);

  function startDispute(m: any) { setDDate(dayKey(m.serviceDate)); setDMeal(m.type); setDReason(''); setError(''); setMessage(''); setTab('disputes'); }
  async function submitDispute() {
    setError(''); setMessage('');
    const reason = dReason.trim();
    if (!dDate) { setError('Choose the date of the meal.'); return; }
    if (reason.length < 5) { setError('Please explain the issue in at least 5 characters.'); return; }
    const entry = meals.find(m => dayKey(m.serviceDate) === dDate && m.type === dMeal);
    if (!entry) { setError(`No ${MEAL[dMeal].toLowerCase()} is recorded for you on that date. Check the date and meal.`); return; }
    if (disputeFor(entry.id)) { setError('You have already raised a dispute for this meal.'); return; }
    if (!canDisputeMeal(entry)) { setError('This meal can no longer be disputed. Disputes must be raised within 7 days of the meal date.'); return; }
    setBusy(true);
    try {
      const r = await fetch(API + '/disputes/' + entry.id, { method: 'POST', headers: { ...headers(), 'Content-Type': 'application/json' }, body: JSON.stringify({ reason }) });
      const d = await r.json();
      if (!r.ok) throw new Error(Array.isArray(d.message) ? d.message.join(', ') : d.message || 'Could not submit dispute');
      setDReason(''); setMessage('Dispute submitted. The mess contractor will review it and reply here.'); await load();
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  }

  async function toggleAlerts(on: boolean) {
    setAlertsOn(on); localStorage.setItem('pu_alerts_on', on ? '1' : '0');
    if (on && 'Notification' in window && Notification.permission === 'default') setPermission(await Notification.requestPermission());
  }
  function testAlert() {
    if (!('Notification' in window) || Notification.permission !== 'granted') { setMessage(''); setError('Allow notifications for this site in your browser settings to send a test alert.'); return; }
    new Notification('Lunch marked', { body: previewBody, icon: '/icon.svg' }); setError('');
  }
  const previewBody = `${me?.name?.split(' ')[0] ?? 'Hi'}, your lunch was recorded at ${placeLabel ?? 'your mess'}. This month so far: ${money(monthTotal)}. Wrong? Dispute within 7 days.`;

  const tabs: [Tab, string][] = [['attendance', 'Attendance log'], ['bill', 'Bill & payment'], ['disputes', 'Disputes'], ['alerts', 'Alerts']];

  const MealRows = ({ list }: { list: any[] }) => (
    <>{list.map(m => {
      const d = disputeFor(m.id);
      return (
        <div className="meal-line" key={m.id}>
          <b>{m.mealTaken === false ? 'Extras only' : MEAL[m.type] || m.type}</b>
          <span className="small">{(m.addOns || []).length ? m.addOns.map((x: any) => `${x.itemName} × ${x.quantity}`).join(', ') : <span className="muted">No extras</span>}
            {canDisputeMeal(m) && !d && <> · <button className="link-btn small" onClick={() => startDispute(m)}>Wrong? Dispute</button></>}
            {d && <> · <span className="muted">Dispute: {d.status === 'OPEN' ? 'Pending' : 'Resolved'}</span></>}
          </span>
          <span className="row" style={{ gap: 8, justifyContent: 'flex-end' }}><b className="num">{money(mealCost(m))}</b>{m.status !== 'CONFIRMED' && <StatusBadge status={m.status} />}</span>
        </div>
      );
    })}</>
  );

  return (
    <main className="container page">
      {error && !me && <Notice tone="bad">{error} <a href="/login">Sign in</a></Notice>}
      {me && <>
        <PageHead eyebrow="Student" title={`Welcome, ${me.name}`} lede={<>{me.mess?.name} · Roll: {me.rollNumber || '—'} · Room: {me.roomNumber || '—'}</>} action={placeLabel ? <Badge tone="info">{placeLabel}</Badge> : undefined} />
        <div className="tabs" role="tablist" aria-label="Student sections" style={{ marginBottom: 16 }}>
          {tabs.map(([id, label]) => <button key={id} role="tab" className="tab" aria-selected={tab === id} onClick={() => { setTab(id); setError(''); setMessage(''); }}>{label}</button>)}
        </div>
        {error && <div style={{ marginBottom: 14 }}><Notice tone="bad">{error}</Notice></div>}
        {message && <div style={{ marginBottom: 14 }}><Notice tone="ok">{message}</Notice></div>}

        {tab === 'attendance' && <div className="stack">
          <section className="card stack-sm">
            <div className="row row-between">
              <div className="row"><button className="btn btn-ghost btn-sm" onClick={() => shift(-1)} aria-label="Previous month">‹</button><h2 style={{ minWidth: 150, textAlign: 'center' }}>{MONTHS[month - 1]} {year}</h2><button className="btn btn-ghost btn-sm" onClick={() => shift(1)} aria-label="Next month">›</button></div>
              <div className="seg" role="group" aria-label="View"><button aria-pressed={view === 'list'} onClick={() => setView('list')}>List</button><button aria-pressed={view === 'calendar'} onClick={() => setView('calendar')}>Calendar</button></div>
            </div>
            <div className="grid grid-sm">
              <div className="stat"><span className="stat-label">Meals</span><span className="stat-value">{mealCount}</span></div>
              <div className="stat"><span className="stat-label">Month total</span><span className="stat-value">{money(monthTotal)}</span></div>
            </div>
            <p className="small muted">Totals include meals and extras, excluding cancelled entries. Your bill is issued after the month closes.</p>
          </section>

          {view === 'calendar' && <section className="card stack-sm">
            <div className="cal" role="grid" aria-label={`${MONTHS[month - 1]} ${year}`}>
              {DOW.map(d => <div key={d} className="cal-dow">{d}</div>)}
              {Array.from({ length: new Date(year, month - 1, 1).getDay() }, (_, i) => <button key={'e' + i} className="cal-day" disabled aria-hidden="true" tabIndex={-1} />)}
              {Array.from({ length: new Date(year, month, 0).getDate() }, (_, i) => {
                const key = `${prefix}-${String(i + 1).padStart(2, '0')}`; const list = monthMeals.filter(m => dayKey(m.serviceDate) === key);
                return (
                  <button key={key} className="cal-day" aria-pressed={pickedDay === key} onClick={() => setPickedDay(pickedDay === key ? '' : key)} aria-label={`${pretty(key)}: ${list.length} meal records`}>
                    <span className="d">{i + 1}</span>
                    <span className="cal-dots">{list.map(m => <i key={m.id} className={m.status !== 'CONFIRMED' ? 'x' : m.type === 'LUNCH' ? 'l' : m.type === 'BREAKFAST' ? 'b' : ''} />)}</span>
                  </button>
                );
              })}
            </div>
            <div className="legend"><span className="b">Breakfast</span><span className="l">Lunch</span><span>Dinner</span><span className="x">Disputed / cancelled</span></div>
            {pickedDay && <div className="day-card"><div className="row row-between"><h3>{pretty(pickedDay)}</h3><b className="num">{money(dayTotal(monthMeals.filter(m => dayKey(m.serviceDate) === pickedDay)))}</b></div>
              {monthMeals.filter(m => dayKey(m.serviceDate) === pickedDay).length ? <MealRows list={monthMeals.filter(m => dayKey(m.serviceDate) === pickedDay)} /> : <p className="muted">No meals recorded on this day.</p>}</div>}
          </section>}

          {view === 'list' && (days.length ? days.map(([key, list]) => <section className="card day-card" key={key}>
            <div className="row row-between"><h3>{pretty(key)}</h3><span className="muted small">{list.filter(m => m.status !== 'VOIDED').length} meal(s) · day total <b className="num" style={{ color: 'var(--ink)' }}>{money(dayTotal(list))}</b></span></div>
            <MealRows list={list} />
          </section>) : <p className="empty">No meals recorded in {MONTHS[month - 1]} {year}.</p>)}
        </div>}

        {tab === 'bill' && <div className="stack">
          <section className="card card-rule stack-sm">
            <div className="card-head"><div><p className="eyebrow">Previous month</p><h2>{MONTHS[prev.getMonth()]} {prev.getFullYear()}</h2></div>{prevBill && <StatusBadge status={prevBill.status} />}</div>
            {prevBill ? <>
              <div className="ledger">{prevBill.lines.map((l: any) => <div className="ledger-line" key={l.id}><span>{l.description}</span><span className="dots" /><span className="num">{money(l.amount)}</span></div>)}
                <div className="ledger-line ledger-total"><span>Total payable</span><span className="dots" /><span className="num">{money(prevBill.totalAmount)}</span></div></div>
              {['ISSUED', 'PARTIALLY_PAID'].includes(prevBill.status) ? <div className="stack-sm">
                <div className="row">
                  {payLink ? <a className="btn btn-primary" href={payLink} target="_blank" rel="noopener noreferrer">Pay via SBI Portal ↗</a> : <a className="btn btn-primary" href="/student/payments">See how to pay</a>}
                  <a className="btn btn-ghost" href="/student/payments">I have paid — submit reference</a>
                </div>
                <p className="small muted">The SBI portal opens in a new tab. After paying, submit the receipt reference so the contractor can verify it. Your bill shows as paid only after verification.</p>
              </div> : <p className="muted">{prevBill.status === 'PAID' ? 'This bill is fully paid. Thank you.' : ''}</p>}
            </> : <p className="muted">No bill has been issued for {MONTHS[prev.getMonth()]} yet. Bills appear here once your contractor issues them.</p>}
          </section>
          {otherBills.length > 0 && <section className="card stack-sm"><h2>Other bills</h2>
            {otherBills.map(b => <details key={b.id} className="card card-flat"><summary>{MONTHS[b.periodMonth - 1]} {b.periodYear} · <b className="num">{money(b.totalAmount)}</b> <StatusBadge status={b.status} /></summary>
              <div className="ledger" style={{ marginTop: 10 }}>{b.lines.map((l: any) => <div className="ledger-line" key={l.id}><span>{l.description}</span><span className="dots" /><span className="num">{money(l.amount)}</span></div>)}</div></details>)}
          </section>}
          <p><a href="/student/payments">Payment instructions and submission history →</a></p>
        </div>}

        {tab === 'disputes' && <div className="stack">
          <section className="card stack-sm">
            <div><h2>Raise a dispute</h2><p className="muted">If a meal was recorded incorrectly, report it within 7 days of the meal date. Accepted disputes remove the meal from bills generated afterwards; bills already issued are not changed automatically.</p></div>
            <div className="form-grid">
              <div className="field"><label htmlFor="dp-date">Date</label><input id="dp-date" type="date" value={dDate} max={new Date().toISOString().slice(0, 10)} onChange={e => setDDate(e.target.value)} /></div>
              <div className="field"><label htmlFor="dp-meal">Meal type</label><select id="dp-meal" value={dMeal} onChange={e => setDMeal(e.target.value)}><option value="BREAKFAST">Breakfast</option><option value="LUNCH">Lunch</option><option value="DINNER">Dinner</option></select></div>
            </div>
            <div className="field"><label htmlFor="dp-reason">Issue description</label><textarea id="dp-reason" aria-label="Dispute reason" placeholder="Describe what is incorrect (min. 5 characters)" value={dReason} onChange={e => setDReason(e.target.value)} rows={3} /></div>
            <div><button className="btn btn-primary" disabled={busy} onClick={submitDispute}>{busy ? 'Submitting…' : 'Submit dispute'}</button></div>
          </section>
          <section className="card stack-sm"><h2>Your disputes</h2>
            {disputes.length ? <div className="list">{disputes.map(d => { const m = meals.find(x => x.id === d.mealEntryId); return (
              <div key={d.id} className="list-row" style={{ alignItems: 'flex-start' }}><div className="stack-sm" style={{ flex: 1, minWidth: 240 }}>
                <b>{m ? `${MEAL[m.type] || m.type} · ${pretty(dayKey(m.serviceDate))}` : 'Meal entry'}</b>
                <span className="small">Reason: {d.reason}</span>
                {d.response && <span className="small"><b>Reply:</b> {d.response}</span>}
              </div>
              <span className="row">{d.status === 'OPEN' ? <Badge tone="warn">Pending</Badge> : <Badge tone="ok">Resolved</Badge>}{d.status === 'ACCEPTED' && <Badge tone="ok">Accepted</Badge>}{d.status === 'REJECTED' && <Badge tone="bad">Rejected</Badge>}</span></div>); })}</div>
              : <p className="empty">You have not raised any disputes.</p>}
          </section>
        </div>}

        {tab === 'alerts' && <div className="stack">
          <section className="card stack-sm">
            <div className="card-head"><div><h2>Meal alerts on your phone</h2><p className="muted">Get a message the moment lunch or dinner is marked for you, so a wrong entry is caught the same day.</p></div><Badge tone="warn">Preview</Badge></div>
            <label className="switch"><input type="checkbox" role="switch" checked={alertsOn} onChange={e => toggleAlerts(e.target.checked)} /><span className="track" aria-hidden="true" /><span>Alert me when a meal is marked</span></label>
            <div className="stack-sm">
              <label className="check"><input type="checkbox" checked disabled /><span>Push notification <small className="muted">· this device</small></span></label>
              <label className="check"><input type="checkbox" disabled /><span>SMS <small className="muted">· not available yet</small></span></label>
              <label className="check"><input type="checkbox" disabled /><span>WhatsApp <small className="muted">· not available yet</small></span></label>
            </div>
            <p className="small muted">This shows exactly what an alert will look like. Delivery to your phone starts when your mess switches on push notifications on the server; until then, check your attendance log for every entry.</p>
          </section>
          <section className="card stack-sm"><h3>Live preview</h3>
            <div className="notif-preview" aria-label="Notification preview"><span className="ico" aria-hidden="true">PU</span><span><b>Lunch marked</b><small>PU Hostel Mess · now</small><span className="small">{previewBody}</span></span></div>
            <div className="row"><button className="btn btn-ghost btn-sm" onClick={testAlert} disabled={!alertsOn}>Send a test alert to this device</button>{permission === 'denied' && <span className="small muted">Notifications are blocked in your browser settings.</span>}</div>
          </section>
        </div>}
      </>}
    </main>
  );
}
