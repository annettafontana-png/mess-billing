'use client';
import { useEffect, useState } from 'react';
import { API, getName, getRole, getToken, Role } from '@/lib/auth';
import { Notice } from '@/components/ui';

const localDate = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); };

type Stats = { students: string; meals: string; disputes: string; pending: string; low: string };
const DASH = '—';

const MANAGER_TILES: [string, string, string][] = [
  ['/attendance', 'Mark attendance', 'Record who ate lunch or dinner, with extras.'],
  ['/students', 'Student roster', 'Import from PDF, photo or Excel, or add students one by one.'],
  ['/pricing', 'Meal rates & add-ons', 'Set lunch and dinner prices and extra items.'],
  ['/billing', 'Monthly billing', 'Preview, generate and issue itemised bills.'],
  ['/payments', 'Payments & collection', 'Payment instructions and student payment checks.'],
  ['/inventory', 'Inventory & stock', 'Stock levels, low-stock alerts and adjustments.'],
  ['/disputes', 'Meal disputes', 'Review student reports and decide.'],
  ['/student-access', 'Student logins', 'Set or reset a student’s temporary password.'],
];

function Landing() {
  return (
    <main className="container">
      <section className="hero">
        <div className="stack">
          <p className="eyebrow">Panjab University · Hostel messes</p>
          <h1>Every meal on record. Every bill itemised.</h1>
          <p className="lede">Mess staff mark lunch and dinner as students eat. Students see each entry, the extras charged and the running total, and can dispute anything that looks wrong before the month closes.</p>
          <div className="row">
            <a className="btn btn-primary" href="/login">Sign in</a>
            <a className="btn btn-ghost" href="/signup">Create a mess account</a>
          </div>
        </div>
        <div className="card card-rule">
          <h2>How a month works</h2>
          <ol className="steps" style={{ marginTop: 14 }}>
            <li><span><b>Meals are marked.</b> The contractor records lunch or dinner with any extras such as paneer or sweet.</span></li>
            <li><span><b>Students check.</b> The attendance log shows each meal and its cost. Wrong entry? Raise a dispute.</span></li>
            <li><span><b>The bill is issued.</b> Only confirmed meals are billed, with every line visible.</span></li>
            <li><span><b>Payment is verified.</b> Pay through the SBI portal and submit the reference for the contractor to confirm.</span></li>
          </ol>
        </div>
      </section>
      <section className="grid" style={{ marginTop: 28 }}>
        <div className="card"><h3>Students</h3><p className="muted" style={{ marginTop: 6 }}>Daily attendance log, extras, monthly bill and payment, and a dispute form with a status tracker.</p></div>
        <div className="card"><h3>Mess contractors</h3><p className="muted" style={{ marginTop: 6 }}>Single and bulk marking with a confirmation step, price control, roster import, billing and stock.</p></div>
        <div className="card"><h3>Wardens</h3><p className="muted" style={{ marginTop: 6 }}>Every bill from both messes of the hostel, late fines you can raise or reduce, and the receipts students upload.</p></div>
      </section>
    </main>
  );
}

function Dashboard({ role, name }: { role: Role; name: string }) {
  const [stats, setStats] = useState<Stats>({ students: DASH, meals: DASH, disputes: DASH, pending: DASH, low: DASH });
  const manager = role !== 'STUDENT';

  useEffect(() => {
    if (!manager) return;
    const headers = { Authorization: 'Bearer ' + getToken() };
    const get = async (path: string) => { const r = await fetch(API + path, { headers }); if (!r.ok) throw new Error(String(r.status)); return r.json(); };
    let cancelled = false;
    Promise.allSettled([
      get('/students'), get('/meals?serviceDate=' + localDate()), get('/disputes'), get('/payments/submissions'), get('/inventory'),
    ]).then(([s, m, d, p, i]) => {
      if (cancelled) return;
      const n = (r: PromiseSettledResult<any>, f: (v: any[]) => number) => (r.status === 'fulfilled' && Array.isArray(r.value) ? String(f(r.value)) : DASH);
      setStats({
        students: n(s, v => v.length),
        meals: n(m, v => v.length),
        disputes: n(d, v => v.filter(x => x.status === 'OPEN').length),
        pending: n(p, v => v.filter(x => x.status === 'PENDING').length),
        low: n(i, v => v.filter(x => x.isLowStock).length),
      });
    });
    return () => { cancelled = true; };
  }, [manager]);

  if (!manager) {
    return (
      <main className="container page">
        <div className="page-head"><div><p className="eyebrow">Student</p><h1>Welcome{name ? `, ${name}` : ''}</h1><p className="lede">Check your meals, see your bill and pay it.</p></div></div>
        <div className="grid">
          <a className="tile" href="/student"><strong>My meals &amp; bills</strong><span>Attendance log, monthly bill, disputes.</span></a>
          <a className="tile" href="/student/payments"><strong>Pay mess bill</strong><span>Payment instructions and reference submission.</span></a>
        </div>
      </main>
    );
  }

  const cards: [string, string, string][] = [
    ['Students on roster', stats.students, 'Active students in this mess'],
    ['Meal records today', stats.meals, 'Across all meal sessions'],
    ['Open disputes', stats.disputes, 'Waiting for your decision'],
    ['Payments to verify', stats.pending, 'Student payment references'],
    ['Low-stock items', stats.low, 'At or below minimum level'],
  ];
  return (
    <main className="container page">
      <div className="page-head">
        <div><p className="eyebrow">Mess contractor workspace</p><h1>{name ? `Welcome, ${name}` : 'Welcome'}</h1><p className="lede">Today’s position for your mess. Figures show “—” when your account cannot read them.</p></div>
        <a className="btn btn-primary" href="/attendance">Mark attendance</a>
      </div>
      <section className="grid grid-sm" aria-label="Today at a glance">
        {cards.map(([label, value, note]) => (
          <div className="card stat" key={label}><span className="stat-label">{label}</span><span className="stat-value">{value}</span><span className="stat-note">{note}</span></div>
        ))}
      </section>
      <h2 style={{ margin: '30px 0 14px' }}>Workspace</h2>
      <section className="grid">
        {MANAGER_TILES.map(([href, title, text]) => <a className="tile" key={href} href={href}><strong>{title}</strong><span>{text}</span></a>)}
      </section>
      {role === 'PLATFORM_ADMIN' && <div style={{ marginTop: 20 }}><Notice tone="info">You are signed in as a platform administrator.</Notice></div>}
    </main>
  );
}

export default function Home() {
  const [state, setState] = useState<{ ready: boolean; token: string; role: Role; name: string }>({ ready: false, token: '', role: '', name: '' });
  useEffect(() => {
    const read = () => setState({ ready: true, token: getToken(), role: getRole(), name: getName() });
    read();
    window.addEventListener('pu:session', read);
    return () => window.removeEventListener('pu:session', read);
  }, []);
  const isWarden = state.ready && !!state.token && state.role === 'WARDEN';
  useEffect(() => { if (isWarden) window.location.replace('/warden'); }, [isWarden]);
  if (!state.ready || isWarden) return <main className="container page" aria-busy="true" />;
  return state.token ? <Dashboard role={state.role} name={state.name} /> : <Landing />;
}
