'use client';
import {useCallback,useEffect,useState} from 'react';
import { Notice, PageHead, StatusBadge } from '@/components/ui';
import { DEFAULT_SBI_COLLECT_URL, paymentLinkFor, parseSlug } from '@/lib/pu';
const API=process.env.NEXT_PUBLIC_API_URL??'http://localhost:4000/api';
const money=(v:any)=>'₹'+Number(v).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
export default function StudentPaymentsPage(){
 const [me,setMe]=useState<any>(null),[token,setToken]=useState(''),[bills,setBills]=useState<any[]>([]),[setup,setSetup]=useState<any>(null),[submissions,setSubmissions]=useState<any[]>([]),[refs,setRefs]=useState<Record<string,string>>({}),[notes,setNotes]=useState<Record<string,string>>({}),[busy,setBusy]=useState(''),[error,setError]=useState(''),[message,setMessage]=useState('');
 useEffect(()=>setToken(localStorage.getItem('messflow_access_token')||''),[]);
 const request=useCallback(async(path:string,init:RequestInit={})=>{const r=await fetch(API+path,{...init,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,...init.headers}});const d=await r.json();if(!r.ok)throw new Error(Array.isArray(d.message)?d.message.join(', '):d.message||'Request failed');return d;},[token]);
 const load=useCallback(async()=>{const [b,s,p,m]=await Promise.all([request('/student-portal/bills'),request('/payments/setup'),request('/payments/mine'),request('/student-portal/me')]);setBills(b);setSetup(s);setSubmissions(p);setMe(m);},[request]);
 useEffect(()=>{if(token)load().catch(e=>setError(e.message));},[token,load]);
 async function submit(bill:any){const reference=(refs[bill.id]||'').trim();if(reference.length<4){setError('Enter the UPI UTR / SBI Collect receipt or transaction reference.');return;}setBusy(bill.id);setError('');setMessage('');try{await request('/payments/bills/'+bill.id+'/submit',{method:'POST',body:JSON.stringify({amount:Number(bill.totalAmount),reference,note:notes[bill.id]||''})});setMessage('Payment reference submitted. Your bill remains unpaid until the mess manager verifies it.');setRefs(x=>({...x,[bill.id]:''}));await load();}catch(e:any){setError(e.message);}finally{setBusy('');}}
 const latest=(id:string)=>submissions.find(p=>p.billId===id&&p.status==='PENDING')||submissions.find(p=>p.billId===id);
 const place=parseSlug(me?.mess?.slug);
 const portal=place?paymentLinkFor(place.hostel,place.mess):(setup?.method==='SBI_COLLECT'?DEFAULT_SBI_COLLECT_URL:null);
 const outstanding=bills.filter(b=>['ISSUED','PARTIALLY_PAID'].includes(b.status));
 return <main className="container page">
  <PageHead eyebrow="Student" title="Pay mess bill" lede="Follow the payment instructions for your mess, then submit the transaction reference. Your bill is marked paid only after the contractor verifies the payment." action={<a className="btn btn-ghost btn-sm" href="/student">← Student portal</a>} />
  <div className="stack">
   {portal && <section className="card card-rule stack-sm"><h2>Pay online</h2>
    <p className="muted">{place?`Your mess: ${place.hostel} · ${place.mess}. `:''}Opens the SBI Collect portal in a new tab. Keep the receipt or reference number it gives you.</p>
    <div><a className="btn btn-primary" href={portal} target="_blank" rel="noopener noreferrer">Pay via SBI Portal ↗</a></div></section>}
   {setup?<section className="card stack-sm"><h2>Payment method: {setup.method==='UPI_QR'?'UPI QR / UPI ID':setup.method==='SBI_COLLECT'?'SBI Collect':'Manual payment'}</h2>
    {setup.method==='UPI_QR'&&<>{setup.qrImageUrl&&<img src={setup.qrImageUrl} alt="Mess payment QR code" style={{width:220,maxWidth:'100%',display:'block'}}/>}{setup.upiId&&<p>UPI ID: <b>{setup.upiId}</b></p>}</>}
    {setup.institutionName&&<p>Institution / payee: <b>{setup.institutionName}</b></p>}
    {setup.instructions&&<p style={{whiteSpace:'pre-wrap'}}>{setup.instructions}</p>}
    {setup.method==='GATEWAY_LATER'&&<p>Online gateway payments are not enabled yet. Please contact your mess manager for payment instructions.</p>}
   </section>:<Notice tone="info">The mess has not configured payment instructions yet. Please contact the mess manager.</Notice>}

   <section className="stack-sm"><h2>Outstanding bills</h2>
    {outstanding.map(b=>{const sub=latest(b.id);return <section key={b.id} className="card stack-sm">
     <div className="row row-between"><h3>{new Date(b.periodYear,b.periodMonth-1).toLocaleString('en-IN',{month:'long',year:'numeric'})}</h3><b className="num">{money(b.totalAmount)}</b></div>
     <p><StatusBadge status={b.status}/></p>
     {sub&&<p className="small">Latest submission: <StatusBadge status={sub.status}/> · {sub.reference}{sub.reviewNote&&' · '+sub.reviewNote}</p>}
     {(!sub||sub.status==='REJECTED')&&setup&&setup.method!=='GATEWAY_LATER'&&<>
      <div className="field"><label htmlFor={`ref-${b.id}`}>Transaction / receipt reference</label><input id={`ref-${b.id}`} value={refs[b.id]||''} onChange={e=>setRefs(x=>({...x,[b.id]:e.target.value}))} placeholder="UPI UTR or SBI Collect receipt number"/></div>
      <div className="field"><label htmlFor={`note-${b.id}`}>Optional note</label><input id={`note-${b.id}`} value={notes[b.id]||''} onChange={e=>setNotes(x=>({...x,[b.id]:e.target.value}))} placeholder="Payment date / other details"/></div>
      <div><button className="btn btn-primary" disabled={busy===b.id} onClick={()=>submit(b)}>{busy===b.id?'Submitting…':'I have paid — submit reference'}</button></div></>}
    </section>})}
    {!outstanding.length&&<p className="empty">No outstanding issued bills.</p>}
   </section>

   <section className="card stack-sm"><h2>Payment history</h2>
    <div className="list">{submissions.map(p=><div className="list-row" key={p.id}><span>{new Date(p.createdAt).toLocaleDateString('en-IN')} · {p.reference}{p.reviewNote?' · '+p.reviewNote:''}</span><span className="row"><b className="num">{money(p.amount)}</b><StatusBadge status={p.status}/></span></div>)}</div>
    {!submissions.length&&<p className="muted">No payments submitted yet.</p>}
   </section>
   {error&&<Notice tone="bad">{error}</Notice>}{message&&<Notice tone="ok">{message}</Notice>}
  </div>
 </main>;
}
