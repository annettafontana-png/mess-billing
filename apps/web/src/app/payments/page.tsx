'use client';
import {useCallback,useEffect,useState} from 'react';
import { ManagerNav, Notice, PageHead, StatusBadge } from '@/components/ui';
const API=process.env.NEXT_PUBLIC_API_URL??'http://localhost:4000/api';
type Setup={method:'UPI_QR'|'SBI_COLLECT'|'OTHER_MANUAL'|'GATEWAY_LATER';upiId?:string|null;qrImageUrl?:string|null;institutionName?:string|null;instructions?:string|null};
export default function PaymentsPage(){
 const [token,setToken]=useState(''),[setup,setSetup]=useState<Setup>({method:'UPI_QR'}),[rows,setRows]=useState<any[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[notes,setNotes]=useState<Record<string,string>>({});
 useEffect(()=>setToken(localStorage.getItem('messflow_access_token')||''),[]);
 const request=useCallback(async(path:string,init:RequestInit={})=>{const r=await fetch(API+path,{...init,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,...init.headers}});const d=await r.json();if(!r.ok)throw new Error(Array.isArray(d.message)?d.message.join(', '):d.message||'Request failed');return d;},[token]);
 const load=useCallback(async()=>{const [s,p]=await Promise.all([request('/payments/setup'),request('/payments/submissions')]);if(s)setSetup(s);setRows(p);},[request]);
 useEffect(()=>{if(token)load().catch(e=>setError(e.message));},[token,load]);
 async function run(fn:()=>Promise<void>){setBusy(true);setError('');setMessage('');try{await fn();}catch(e:any){setError(e.message);}finally{setBusy(false);}}
 const save=()=>run(async()=>{await request('/payments/setup',{method:'PUT',body:JSON.stringify(setup)});setMessage('Payment instructions saved for this mess.');await load();});
 const review=(id:string,decision:'APPROVED'|'REJECTED')=>run(async()=>{await request('/payments/submissions/'+id+'/review',{method:'PATCH',body:JSON.stringify({decision,reviewNote:notes[id]||''})});setMessage(decision==='APPROVED'?'Payment verified; bill marked paid.':'Payment submission rejected.');await load();});
 const set=(key:keyof Setup,value:string)=>setSetup(s=>({...s,[key]:value}));
 return <main className="container page">
  <ManagerNav active="/payments" />
  <PageHead eyebrow="Collection" title="Payments & collection" lede="Configure collection separately for this mess. Student payment claims are manual and must be checked against your bank, UPI or SBI Collect records before approval." />
  <div className="stack">
   <section className="card stack-sm">
    <h2>Student payment instructions</h2>
    <div className="field"><label htmlFor="pm-method">Collection method</label><select id="pm-method" value={setup.method} onChange={e => set('method', e.target.value)}><option value="UPI_QR">UPI QR / UPI ID</option><option value="SBI_COLLECT">SBI Collect portal</option><option value="OTHER_MANUAL">Other manual payment</option><option value="GATEWAY_LATER">Payment gateway (later)</option></select></div>
    {setup.method === 'UPI_QR' && <div className="form-grid">
     <div className="field"><label htmlFor="pm-upi">UPI ID</label><input id="pm-upi" value={setup.upiId || ''} onChange={e => set('upiId', e.target.value)} placeholder="messname@upi" /></div>
     <div className="field"><label htmlFor="pm-qr">QR image URL</label><input id="pm-qr" value={setup.qrImageUrl || ''} onChange={e => set('qrImageUrl', e.target.value)} placeholder="https://…" /></div>
    </div>}
    {setup.method === 'SBI_COLLECT' && <>
     <div className="field"><label htmlFor="pm-inst">Educational institute / payee name</label><input id="pm-inst" value={setup.institutionName || ''} onChange={e => set('institutionName', e.target.value)} placeholder="Exact name shown in SBI Collect" /></div>
     <p className="small muted">Enter clear instructions for students to open SBI Collect, select the correct educational institution and payment category, and keep the receipt or reference number. This app does not connect to or reconcile SBI Collect automatically.</p>
    </>}
    {setup.method !== 'GATEWAY_LATER' && <div className="field"><label htmlFor="pm-ins">Instructions for students</label><textarea id="pm-ins" rows={4} value={setup.instructions || ''} onChange={e => set('instructions', e.target.value)} placeholder="Explain the steps and what reference number the student must submit." /></div>}
    <div><button className="btn btn-primary" disabled={busy} onClick={save}>Save payment setup</button></div>
   </section>

   <section className="card stack-sm">
    <div className="card-head"><div><h2>Student payment submissions</h2><p className="muted">Approve only after independently confirming the payment has reached the correct account.</p></div></div>
    <div className="list">{rows.map(p => <article key={p.id} className="list-row" style={{ alignItems: 'flex-start' }}>
     <div className="stack-sm" style={{ flex: 1, minWidth: 260 }}>
      <div className="row row-between"><b>{p.student.name} · {p.student.rollNumber || 'No roll number'}</b><StatusBadge status={p.status} /></div>
      <p>{new Date(p.bill.periodYear, p.bill.periodMonth - 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' })} bill · <b className="num">₹{Number(p.amount).toFixed(2)}</b> · Reference: <b>{p.reference}</b></p>
      <p className="small muted">Student note: {p.note || '—'}</p>
      {p.reviewNote && <p className="small">Review note: {p.reviewNote}</p>}
      {p.status === 'PENDING' && <>
       <div className="field"><label htmlFor={`pn-${p.id}`} className="sr-only">Note to student</label><textarea id={`pn-${p.id}`} rows={2} placeholder="Optional note to student" value={notes[p.id] || ''} onChange={e => setNotes(n => ({ ...n, [p.id]: e.target.value }))} /></div>
       <div className="row"><button className="btn btn-primary btn-sm" disabled={busy} onClick={() => review(p.id, 'APPROVED')}>Verify &amp; mark paid</button><button className="btn btn-danger btn-sm" disabled={busy} onClick={() => review(p.id, 'REJECTED')}>Reject</button></div>
      </>}
     </div>
    </article>)}</div>
    {!rows.length && <p className="empty">No payment submissions yet.</p>}
   </section>
   {error && <Notice tone="bad">{error}</Notice>}{message && <Notice tone="ok">{message}</Notice>}
  </div>
 </main>;
}
