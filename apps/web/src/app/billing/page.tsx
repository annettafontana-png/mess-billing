'use client';
import {useEffect,useState} from 'react';
import { ManagerNav, Notice, PageHead, StatusBadge } from '@/components/ui';
const API=process.env.NEXT_PUBLIC_API_URL??'http://localhost:4000/api';
type Charge={id:string;name:string;calculationType:'PERCENTAGE'|'FIXED';value:string|number;isActive:boolean};
const money=(v:any)=>'₹'+Number(v).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const monthName=(m:number)=>new Date(2000,m-1,1).toLocaleString('en-IN',{month:'long'});
export default function BillingPage(){
 const now=new Date(),[token,setToken]=useState(''),[year,setYear]=useState(now.getFullYear()),[month,setMonth]=useState(now.getMonth()+1),[preview,setPreview]=useState<any>(null),[bills,setBills]=useState<any[]>([]),[charges,setCharges]=useState<Charge[]>([]),[name,setName]=useState('GST'),[kind,setKind]=useState<'PERCENTAGE'|'FIXED'>('PERCENTAGE'),[value,setValue]=useState(''),[includeAdditionalCharges,setIncludeAdditionalCharges]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 useEffect(()=>setToken(localStorage.getItem('messflow_access_token')||''),[]);
 async function request(path:string,init:RequestInit={}){const r=await fetch(API+path,{...init,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,...init.headers}}),d=await r.json();if(!r.ok)throw new Error(d.message||'Request failed');return d;}
 async function refresh(){const [p,b,c]=await Promise.all([request('/billing/preview?year='+year+'&month='+month+'&includeAdditionalCharges='+includeAdditionalCharges),request('/billing?year='+year+'&month='+month),request('/billing/charges')]);setPreview(p);setBills(b);setCharges(c);}
 async function run(fn:()=>Promise<void>){setBusy(true);setError('');setMessage('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'Request failed');}finally{setBusy(false);}}
 useEffect(()=>{if(token)run(refresh);},[token,year,month,includeAdditionalCharges]);
 const add=()=>run(async()=>{await request('/billing/charges',{method:'POST',body:JSON.stringify({name,calculationType:kind,value:Number(value)})});setName('');setValue('');setMessage('Charge saved. It applies to future bills generated for every student in this mess.');await refresh();});
 const toggle=(c:Charge)=>run(async()=>{await request('/billing/charges/'+c.id,{method:'PATCH',body:JSON.stringify({isActive:!c.isActive})});await refresh();});
 const generate=()=>run(async()=>{const d=await request('/billing/generate',{method:'POST',body:JSON.stringify({year,month,includeAdditionalCharges})});setMessage('Generated '+d.created+' draft bill(s); '+d.skippedExisting+' already existed.');await refresh();});
 const issue=(id:string)=>run(async()=>{await request('/billing/'+id+'/issue',{method:'POST'});await refresh();setMessage('Bill issued.');});
 return <main className="container page">
  <ManagerNav active="/billing" />
  <PageHead eyebrow="Contractor workspace" title="Monthly billing" lede="Configure tax and other charges once for this mess. Every newly generated student bill includes each active charge, and each bill stores a snapshot of the amount charged." />
  <div className="stack">
   <section className="card stack-sm">
    <div className="card-head"><div><h2>Tax &amp; other charges</h2><p className="muted">Applies to all students of this mess.</p></div></div>
    <div className="form-grid">
     <div className="field"><label htmlFor="bc-name">Charge name</label><input id="bc-name" value={name} onChange={e => setName(e.target.value)} placeholder="GST / Maintenance / Service" /></div>
     <div className="field"><label htmlFor="bc-kind">Type</label><select id="bc-kind" value={kind} onChange={e => setKind(e.target.value as any)}><option value="PERCENTAGE">Percentage</option><option value="FIXED">Fixed amount per student</option></select></div>
     <div className="field"><label htmlFor="bc-value">{kind === 'PERCENTAGE' ? 'Rate (%)' : 'Amount (₹)'}</label><input id="bc-value" type="number" min="0.01" step="0.01" value={value} onChange={e => setValue(e.target.value)} /></div>
     <div><button className="btn btn-primary" disabled={busy || !name.trim() || !(Number(value) > 0)} onClick={add}>Add charge</button></div>
    </div>
    <p className="small muted">Percentage charges are calculated on the meal + add-on subtotal. Fixed charges are added once to each student’s monthly bill. Check applicable tax rules and rates before enabling tax entries.</p>
    <div className="list">{charges.map(c => <div className="list-row" key={c.id}><span><b>{c.name}</b> · <span className="num">{c.calculationType === 'PERCENTAGE' ? c.value + '%' : money(c.value)}</span> <span className={c.isActive ? 'badge badge-ok' : 'badge badge-neutral'} style={{ marginLeft: 8 }}>{c.isActive ? 'Active' : 'Inactive'}</span></span><button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => toggle(c)}>{c.isActive ? 'Deactivate' : 'Activate'}</button></div>)}</div>
   </section>

   <section className="card stack-sm">
    <div className="form-grid">
     <div className="field"><label htmlFor="bm-month">Billing month</label><select id="bm-month" value={month} onChange={e => setMonth(Number(e.target.value))}>{Array.from({ length: 12 }, (_, i) => i + 1).map(m => <option key={m} value={m}>{monthName(m)}</option>)}</select></div>
     <div className="field"><label htmlFor="bm-year">Year</label><input id="bm-year" type="number" min="2020" max="2100" value={year} onChange={e => setYear(Number(e.target.value))} /></div>
    </div>
    <label className="check"><input type="checkbox" checked={includeAdditionalCharges} onChange={e => setIncludeAdditionalCharges(e.target.checked)} /><span>Apply all active tax / other charges to every newly generated student bill<br /><small className="muted">Turn this off to generate this month’s bills without the configured charges. It affects only new bills; existing bills are not changed.</small></span></label>
    {preview && <>
     <div className="grid grid-sm">{[['Students', preview.studentsWithMeals], ['Meal records', preview.mealEntries], ['Meals', money(preview.baseTotal)], ['Add-ons', money(preview.addOnTotal)], ['Tax / charges', money(preview.chargeTotal || 0)], ['Final total', money(preview.grandTotal)]].map(([k, v]) => <div className="stat card card-flat" key={String(k)}><span className="stat-label">{k}</span><span className="stat-value" style={{ fontSize: '1.5rem' }}>{v}</span></div>)}</div>
     <div className="row row-between"><span className="muted">{preview.alreadyGenerated} bill(s) already generated</span><button className="btn btn-primary" disabled={busy || !preview.studentsWithMeals} onClick={generate}>Generate draft bills</button></div>
     <h2>Student-wise final payable</h2>
     <div className="table-wrap"><table><thead><tr><th>Student</th><th className="td-num">Meals</th><th className="td-num">Meal charges</th><th className="td-num">Add-ons</th><th className="td-num">Tax / charges</th><th className="td-num">Final bill</th><th>Status</th></tr></thead><tbody>
      {preview.students.map((r: any) => <tr key={r.student.id}><td><b>{r.student.name}</b><small>{r.student.rollNumber || ''}</small></td><td className="td-num">{r.mealCount}</td><td className="td-num">{money(r.baseAmount)}</td><td className="td-num">{money(r.addOnAmount)}</td><td className="td-num">{money(r.chargeAmount || 0)}</td><td className="td-num"><b>{money(r.totalAmount)}</b></td><td>{r.existingBill?.status ? <StatusBadge status={r.existingBill.status} /> : <span className="badge badge-neutral">Not generated</span>}</td></tr>)}
     </tbody></table></div>
    </>}
   </section>

   <section className="card stack-sm">
    <h2>Generated bills · {monthName(month)} {year}</h2>
    <div className="list">{bills.map(b => <div key={b.id} className="list-row"><span><b>{b.student.name}</b> <StatusBadge status={b.status} /></span><span className="row"><b className="num">{money(b.totalAmount)}</b>{b.status === 'DRAFT' && <button className="btn btn-primary btn-sm" onClick={() => issue(b.id)} disabled={busy}>Issue</button>}</span></div>)}</div>
    {!bills.length && <p className="empty">No bills generated for this month yet.</p>}
   </section>
   {message && <Notice tone="ok">{message}</Notice>}{error && <Notice tone="bad">{error}</Notice>}
   <p className="small muted">Only confirmed meals are included. Choose whether to include active charges before generating. Existing bills are never silently recalculated; they are skipped on repeat generation.</p>
  </div>
 </main>;
}
