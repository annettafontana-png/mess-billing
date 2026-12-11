'use client';
import { useEffect, useMemo, useState } from 'react';
import { ManagerNav, Modal, Notice, PageHead } from '@/components/ui';

type Student = { id: string; name: string; rollNumber: string | null; roomNumber: string | null };
type Meal = { studentId: string; type: string };
type AddOn = { id: string; name: string; price: string | number; isActive: boolean };
type Rate = { type: string; unitPrice: string | number };
type Config = Record<string, Record<string, number>>;
type Mode = 'single' | 'bulk';
const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';
const MEAL_LABEL: Record<string, string> = { BREAKFAST: 'Breakfast', LUNCH: 'Lunch', DINNER: 'Dinner' };
const today = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); };
const defaultMeal = () => { const h = new Date().getHours(); return h < 11 ? 'BREAKFAST' : h < 16 ? 'LUNCH' : 'DINNER'; };
const inr = (n: number) => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function AttendancePage() {
  const [token, setToken] = useState(''), [students, setStudents] = useState<Student[]>([]), [addOns, setAddOns] = useState<AddOn[]>([]), [rates, setRates] = useState<Rate[]>([]);
  const [recorded, setRecorded] = useState<Set<string>>(new Set()), [selected, setSelected] = useState<Set<string>>(new Set());
  const [config, setConfig] = useState<Config>({}), [expanded, setExpanded] = useState<Set<string>>(new Set()), [extrasOnly, setExtrasOnly] = useState<Set<string>>(new Set());
  const [type, setType] = useState(defaultMeal), [date, setDate] = useState(today()), [search, setSearch] = useState(''), [mode, setMode] = useState<Mode>('bulk');
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState(''), [confirming, setConfirming] = useState(false);

  async function load(t: string, d: string, mealType: string) {
    const headers = { Authorization: 'Bearer ' + t };
    const results = await Promise.all([fetch(API + '/students', { headers }), fetch(API + '/meals?serviceDate=' + d, { headers }), fetch(API + '/pricing', { headers })]);
    const data = await Promise.all(results.map(r => r.json()));
    if (!results[0].ok) throw new Error(data[0].message || 'Could not load students');
    if (!results[1].ok) throw new Error(data[1].message || 'Could not load attendance');
    if (!results[2].ok) throw new Error(data[2].message || 'Could not load add-ons');
    setStudents(data[0]); setRecorded(new Set((data[1] as Meal[]).filter(m => m.type === mealType).map(m => m.studentId)));
    setAddOns((data[2].addOns || []).filter((a: AddOn) => a.isActive)); setRates(data[2].rates || []);
    setSelected(new Set()); setConfig({}); setExpanded(new Set()); setExtrasOnly(new Set());
  }
  useEffect(() => { const t = window.localStorage.getItem('messflow_access_token'); if (t) { setToken(t); load(t, date, type).catch(e => setError(e.message)); } }, []);
  useEffect(() => { if (token) load(token, date, type).catch(e => setError(e.message)); }, [date, type]);

  const filtered = useMemo(() => students.filter(s => (s.name + ' ' + (s.rollNumber || '') + ' ' + (s.roomNumber || '')).toLowerCase().includes(search.toLowerCase())), [students, search]);
  const available = filtered.filter(s => !recorded.has(s.id));
  const extras = (id: string) => Object.entries(config[id] || {}).filter(([, q]) => q > 0).map(([catalogItemId, quantity]) => ({ catalogItemId, quantity }));
  const addOnOf = (id: string) => addOns.find(a => a.id === id);
  const extrasCost = (id: string) => extras(id).reduce((sum, x) => sum + x.quantity * Number(addOnOf(x.catalogItemId)?.price || 0), 0);
  const baseRate = Number(rates.find(r => r.type === type)?.unitPrice || 0);
  const estimate = [...selected].reduce((sum, id) => sum + (extrasOnly.has(id) ? 0 : baseRate) + extrasCost(id), 0);
  const nameOf = (id: string) => students.find(s => s.id === id)?.name || id;

  const toggle = (id: string) => setSelected(old => {
    if (mode === 'single') return old.has(id) ? new Set() : new Set([id]);
    const n = new Set(old); n.has(id) ? n.delete(id) : n.add(id); return n;
  });
  const chooseMode = (m: Mode) => { setMode(m); if (m === 'single') setSelected(old => new Set([...old].slice(0, 1))); };
  const setQty = (sid: string, aid: string, q: number) => setConfig(old => ({ ...old, [sid]: { ...(old[sid] || {}), [aid]: Math.max(0, Math.min(20, q)) } }));
  const quantity = (sid: string, aid: string, value: string) => setQty(sid, aid, parseInt(value, 10) || 0);
  const qtyOf = (sid: string, aid: string) => config[sid]?.[aid] || 0;

  function review() {
    setError(''); setMessage('');
    const invalid = [...selected].filter(id => extrasOnly.has(id) && !extras(id).length);
    if (invalid.length) { setError('Add at least one extra for every student marked Extras only.'); return; }
    setConfirming(true);
  }

  async function submit() {
    if (!selected.size) return; setBusy(true); setError(''); setMessage('');
    let saved = 0, skipped = 0; const failed: string[] = [];
    try {
      const ids = [...selected]; const invalid = ids.filter(id => extrasOnly.has(id) && !extras(id).length);
      if (invalid.length) { setError('Add at least one extra for every student marked Extras only.'); setBusy(false); return; }
      const withExtras = ids.filter(id => extras(id).length || extrasOnly.has(id)), plain = ids.filter(id => !extras(id).length && !extrasOnly.has(id));
      for (const id of withExtras) {
        const r = await fetch(API + '/meals', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ studentId: id, type, serviceDate: date, regularMeal: !extrasOnly.has(id), addOns: extras(id) }) });
        const d = await r.json(); if (r.ok) saved++; else if (r.status === 400 && String(d.message || '').toLowerCase().includes('already')) skipped++; else failed.push(students.find(s => s.id === id)?.name || id);
      }
      if (plain.length) { const r = await fetch(API + '/meals/bulk', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ studentIds: plain, type, serviceDate: date }) }); const d = await r.json(); if (r.ok) { saved += Number(d.created || 0); skipped += Number(d.skipped || 0); } else failed.push(...plain.map(id => students.find(s => s.id === id)?.name || id)); }
      await load(token, date, type);
      setMessage('Saved ' + saved + ' attendance record(s); ' + skipped + ' already recorded.' + (failed.length ? ' Could not save: ' + failed.join(', ') + '.' : ''));
      if (failed.length) setError('Some records were not saved. Review the listed students before retrying.');
    } catch (e) { try { await load(token, date, type); } catch { /* keep original error */ } setError(e instanceof Error ? e.message : 'Save failed; refresh attendance before retrying.'); }
    finally { setBusy(false); }
  }

  const ids = [...selected];
  const who = ids.length === 1 ? nameOf(ids[0]) : `${ids.length} students`;
  const withExtrasCount = ids.filter(id => extras(id).length).length;
  const onlyId = ids.length === 1 ? ids[0] : null;
  const what = (MEAL_LABEL[type] || type) + (onlyId && extras(onlyId).length ? ' + ' + extras(onlyId).map(x => `${addOnOf(x.catalogItemId)?.name} ×${x.quantity}`).join(', ') : '') + (!onlyId && withExtrasCount ? ` (extras for ${withExtrasCount})` : '');

  return (
    <main className="container page">
      <ManagerNav active="/attendance" />
      <PageHead eyebrow="Mess operations" title="Meal attendance" lede="Select the students served and add extras individually. Extras are charged only to the student you choose." />
      {!token && <Notice tone="info">Sign in to mark attendance. <a href="/login">Sign in</a></Notice>}

      <section className="card stack" aria-label="Session">
        <div className="form-grid">
          <div className="field"><label htmlFor="at-date">Service date</label><input id="at-date" type="date" value={date} onChange={e => setDate(e.target.value)} /></div>
          <div className="field"><label htmlFor="at-meal">Meal session</label><select id="at-meal" value={type} onChange={e => setType(e.target.value)}><option value="BREAKFAST">Breakfast</option><option value="LUNCH">Lunch</option><option value="DINNER">Dinner</option></select></div>
          <div className="field"><label htmlFor="at-find">Find student</label><input id="at-find" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Roll no., name or room no." /></div>
        </div>
        <div className="row row-between">
          <div className="seg" role="group" aria-label="Marking mode">
            <button type="button" aria-pressed={mode === 'single'} onClick={() => chooseMode('single')}>Single student</button>
            <button type="button" aria-pressed={mode === 'bulk'} onClick={() => chooseMode('bulk')}>Bulk select</button>
          </div>
          <p className="small muted num"><b>{recorded.size}</b> already marked · <b>{selected.size}</b> selected · <b>{students.length}</b> on roster</p>
        </div>
      </section>

      <section className="stack-sm" style={{ marginTop: 16 }} aria-label="Students">
        <div className="row row-between">
          <h2>Students ({filtered.length})</h2>
          {mode === 'bulk' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelected(old => old.size === available.length ? new Set() : new Set(available.map(s => s.id)))} disabled={!available.length}>{selected.size === available.length && available.length ? 'Clear selection' : 'Select all available'}</button>}
        </div>
        {filtered.map(s => {
          const isRec = recorded.has(s.id), isSel = selected.has(s.id), open = isSel && (mode === 'single' || expanded.has(s.id));
          return (
            <div key={s.id}>
              <label className={isRec ? 'student-pick is-recorded' : isSel ? 'student-pick is-selected' : 'student-pick'}>
                <input type="checkbox" checked={isRec || isSel} disabled={isRec || busy} onChange={() => toggle(s.id)} />
                <span className="who"><b>{s.name}</b><small>{[s.rollNumber, s.roomNumber ? 'Room ' + s.roomNumber : null].filter(Boolean).join(' · ') || 'No roll or room details'}</small></span>
                <span className={isRec ? 'badge badge-ok' : 'badge badge-neutral'}>{isRec ? 'Recorded' : 'Not marked'}</span>
              </label>
              {!isRec && isSel && (
                <div className="extras-panel">
                  {mode === 'bulk' && <div className="row row-between"><span className="small"><b>Extras</b> · optional, this student only{extras(s.id).length ? ` · ${extras(s.id).length} chosen` : ''}</span><button type="button" className="link-btn" onClick={() => setExpanded(old => { const n = new Set(old); n.has(s.id) ? n.delete(s.id) : n.add(s.id); return n; })} aria-expanded={open}>{open ? 'Hide extras' : '＋ Add extras'}</button></div>}
                  {open && (
                    <>
                      <label className="extra-row"><span className="what"><input type="checkbox" checked={extrasOnly.has(s.id)} disabled={busy} onChange={e => setExtrasOnly(old => { const n = new Set(old); e.target.checked ? n.add(s.id) : n.delete(s.id); return n; })} /><span><b>Student did not take the regular meal</b><br /><small className="muted">Records extras only; the regular meal charge will be ₹0.</small></span></span></label>
                      {addOns.length ? addOns.map(a => {
                        const q = qtyOf(s.id, a.id);
                        return (
                          <div className="extra-row" key={a.id}>
                            <label className="what"><input type="checkbox" checked={q > 0} disabled={busy} onChange={e => setQty(s.id, a.id, e.target.checked ? 1 : 0)} aria-label={`${a.name} for ${s.name}`} /><span>{a.name}<br /><small className="muted num">{inr(Number(a.price))} each</small></span></label>
                            <span className="stepper" role="group" aria-label={`${a.name} quantity for ${s.name}`}>
                              <button type="button" onClick={() => setQty(s.id, a.id, q - 1)} disabled={busy || q <= 0} aria-label="Decrease">−</button>
                              <input type="number" min={0} max={20} step={1} value={q || ''} placeholder="0" onChange={e => quantity(s.id, a.id, e.target.value)} disabled={busy} aria-label={`${a.name} quantity`} style={{ width: 52, minHeight: 40, border: 0, textAlign: 'center', padding: 0, boxShadow: 'none' }} />
                              <button type="button" onClick={() => setQty(s.id, a.id, q + 1)} disabled={busy || q >= 20} aria-label="Increase">＋</button>
                            </span>
                          </div>
                        );
                      }) : <p className="muted small">No active extras. Add them in <a href="/pricing">Pricing</a>.</p>}
                      {extrasOnly.has(s.id) && !extras(s.id).length && <Notice tone="bad">Select at least one extra for an extras-only entry.</Notice>}
                      <p className="small num"><b>Extras total: {inr(extrasCost(s.id))}</b></p>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {!filtered.length && <p className="empty">No students match this search.</p>}
      </section>

      {message && <div style={{ marginTop: 14 }}><Notice tone="ok">{message}</Notice></div>}
      {error && <div style={{ marginTop: 14 }}><Notice tone="bad">{error}</Notice></div>}

      <div className="action-bar">
        <div className="action-bar-inner">
          <span className="num"><b>{selected.size}</b> selected{selected.size > 0 && baseRate > 0 ? <> · estimated <b>{inr(estimate)}</b></> : null}</span>
          <button type="button" className="btn btn-primary" disabled={busy || !selected.size || !token} onClick={review}>{busy ? 'Saving…' : `Review & save · ${selected.size}`}</button>
        </div>
      </div>

      <Modal
        open={confirming}
        title="Confirm attendance"
        onClose={() => setConfirming(false)}
        footer={<>
          <button type="button" className="btn btn-ghost" onClick={() => setConfirming(false)}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={() => { setConfirming(false); void submit(); }}>Confirm &amp; save</button>
        </>}
      >
        <p>Are you sure <b>{who}</b> consumed <b>{what}</b> on <b>{new Date(date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</b>?</p>
        {ids.length > 1 && <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{ids.slice(0, 8).map(id => <li key={id}>{nameOf(id)}{extrasOnly.has(id) ? ' (extras only)' : ''}{extras(id).length ? ': ' + extras(id).map(x => `${addOnOf(x.catalogItemId)?.name} ×${x.quantity}`).join(', ') : ''}</li>)}{ids.length > 8 && <li>…and {ids.length - 8} more</li>}</ul>}
        {baseRate > 0 && <p className="muted small num">Estimated charge: <b>{inr(estimate)}</b>. Students see each entry and can dispute it.</p>}
      </Modal>
    </main>
  );
}
