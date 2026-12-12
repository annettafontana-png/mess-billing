'use client';
import {useCallback,useEffect,useState} from 'react';
import { Modal, Notice, PageHead, StatusBadge } from '@/components/ui';
import { DueNotice } from '@/components/BillView';
import '../../warden/warden.css';
import { DEFAULT_SBI_COLLECT_URL, paymentLinkFor, parseSlug } from '@/lib/pu';
const API=process.env.NEXT_PUBLIC_API_URL??'http://localhost:4000/api';
const money=(v:any)=>'₹'+Number(v).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const MAX_BYTES=5*1024*1024;
const okType=(f:File)=>['image/jpeg','image/png','image/webp','application/pdf'].includes(f.type)||/\.(jpe?g|png|webp|pdf)$/i.test(f.name);
const size=(n:number)=>n<1024*1024?Math.max(1,Math.round(n/1024))+' KB':(n/1024/1024).toFixed(1)+' MB';
const due=(b:any)=>b.fine?b.fine.amountDue:Number(b.totalAmount);
export default function StudentPaymentsPage(){
 const [me,setMe]=useState<any>(null),[token,setToken]=useState(''),[bills,setBills]=useState<any[]>([]),[setup,setSetup]=useState<any>(null),[submissions,setSubmissions]=useState<any[]>([]),[refs,setRefs]=useState<Record<string,string>>({}),[notes,setNotes]=useState<Record<string,string>>({}),[files,setFiles]=useState<Record<string,File|null>>({}),[busy,setBusy]=useState(''),[error,setError]=useState(''),[message,setMessage]=useState(''),[receipt,setReceipt]=useState<{url:string;type:string;title:string}|null>(null);
 useEffect(()=>setToken(localStorage.getItem('messflow_access_token')||''),[]);
 const request=useCallback(async(path:string,init:RequestInit={})=>{const r=await fetch(API+path,{...init,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,...init.headers}});const d=await r.json();if(!r.ok)throw new Error(Array.isArray(d.message)?d.message.join(', '):d.message||'Request failed');return d;},[token]);
 const load=useCallback(async()=>{const [b,s,p,m]=await Promise.all([request('/student-portal/bills'),request('/payments/setup'),request('/payments/mine'),request('/student-portal/me')]);if(m?.mustChangePassword){window.location.replace('/student/password');return;}setBills(b);setSetup(s);setSubmissions(p);setMe(m);},[request]);
 useEffect(()=>{if(token)load().catch(e=>setError(e.message));},[token,load]);
 function pickFile(billId:string,f:File|undefined){
  setError('');
  if(!f){setFiles(x=>({...x,[billId]:null}));return;}
  if(!okType(f)){setError('The receipt must be a JPG, PNG, WebP or PDF file.');return;}
  if(f.size>MAX_BYTES){setError('The receipt must be 5 MB or smaller. This file is '+size(f.size)+'.');return;}
  setFiles(x=>({...x,[billId]:f}));
 }
 async function submit(bill:any){
  const reference=(refs[bill.id]||'').trim(),file=files[bill.id];
  if(reference.length<4){setError('Enter the UPI UTR / SBI Collect receipt or transaction reference.');return;}
  if(!file){setError('Attach your payment receipt (screenshot or PDF) before submitting.');return;}
  setBusy(bill.id);setError('');setMessage('');
  try{
   const fd=new FormData();fd.append('amount',String(due(bill)));fd.append('reference',reference);if((notes[bill.id]||'').trim())fd.append('note',notes[bill.id].trim());fd.append('receipt',file);
   const r=await fetch(API+'/payments/bills/'+bill.id+'/submit',{method:'POST',headers:{Authorization:'Bearer '+token},body:fd});
   const d=await r.json().catch(()=>({}));
   if(!r.ok)throw new Error(Array.isArray(d.message)?d.message.join(', '):d.message||'Could not submit your payment');
   setMessage('Payment reference and receipt submitted. Your bill remains unpaid until the mess manager verifies it.');
   setRefs(x=>({...x,[bill.id]:''}));setNotes(x=>({...x,[bill.id]:''}));setFiles(x=>({...x,[bill.id]:null}));await load();
  }catch(e:any){setError(e.message);}finally{setBusy('');}
 }
 async function viewReceipt(p:any){
  setError('');
  try{
   const r=await fetch(API+'/payments/receipts/'+p.id,{headers:{Authorization:'Bearer '+token}});
   if(!r.ok){const d=await r.json().catch(()=>({}));throw new Error(d.message||'Could not open the receipt');}
   const blob=await r.blob();setReceipt({url:URL.createObjectURL(blob),type:blob.type,title:p.reference});
  }catch(e:any){setError(e.message);}
 }
 const closeReceipt=useCallback(()=>{setReceipt(r=>{if(r)URL.revokeObjectURL(r.url);return null;});},[]);
 const latest=(id:string)=>submissions.find(p=>p.billId===id&&p.status==='PENDING')||submissions.find(p=>p.billId===id);
 const place=parseSlug(me?.mess?.slug);
 const portal=place?paymentLinkFor(place.hostel,place.mess):(setup?.method==='SBI_COLLECT'?DEFAULT_SBI_COLLECT_URL:null);
 const outstanding=bills.filter(b=>['ISSUED','PARTIALLY_PAID'].includes(b.status));
 return <main className="container page">
  <PageHead eyebrow="Student" title="Pay mess bill" lede="Pay the full amount due, then upload your receipt and its reference. Your bill is marked paid only after the contractor verifies the payment." action={<a className="btn btn-ghost btn-sm" href="/student">← Student portal</a>} />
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
    {outstanding.map(b=>{const sub=latest(b.id),file=files[b.id],amount=due(b);return <section key={b.id} className="card stack-sm">
     <div className="row row-between"><h3>{new Date(b.periodYear,b.periodMonth-1).toLocaleString('en-IN',{month:'long',year:'numeric'})}</h3><b className="num" style={{fontSize:'1.2rem'}}>{money(amount)}</b></div>
     <p className="small muted num">Bill {money(b.totalAmount)}{b.fine&&b.fine.fine>0?<> + late fine {money(b.fine.fine)}</>:null}</p>
     <p><StatusBadge status={b.status}/></p>
     <DueNotice bill={b}/>
     {sub&&<p className="small">Latest submission: <StatusBadge status={sub.status}/> · {sub.reference}{sub.reviewNote&&' · '+sub.reviewNote}</p>}
     {sub&&sub.status==='PENDING'&&<Notice tone="info">Your payment is waiting for the mess manager to verify it. You do not need to submit it again.</Notice>}
     {(!sub||sub.status==='REJECTED')&&setup&&setup.method!=='GATEWAY_LATER'&&<>
      <div className="field"><label htmlFor={`ref-${b.id}`}>Transaction / receipt reference</label><input id={`ref-${b.id}`} value={refs[b.id]||''} onChange={e=>setRefs(x=>({...x,[b.id]:e.target.value}))} placeholder="UPI UTR or SBI Collect receipt number"/></div>
      <div className="field"><label htmlFor={`file-${b.id}`}>Payment receipt</label><input id={`file-${b.id}`} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>{pickFile(b.id,e.target.files?.[0]);e.target.value='';}}/><small>JPG, PNG, WebP or PDF, up to 5 MB. A clear screenshot of the successful payment works.</small>{file&&<small><b>{file.name}</b> · {size(file.size)} · <button type="button" className="link-btn small" onClick={()=>pickFile(b.id,undefined)}>Remove</button></small>}</div>
      <div className="field"><label htmlFor={`note-${b.id}`}>Optional note</label><input id={`note-${b.id}`} value={notes[b.id]||''} onChange={e=>setNotes(x=>({...x,[b.id]:e.target.value}))} placeholder="Payment date / other details"/></div>
      <div><button className="btn btn-primary" disabled={busy===b.id||(refs[b.id]||'').trim().length<4||!file} onClick={()=>submit(b)}>{busy===b.id?'Uploading…':`Submit payment of ${money(amount)}`}</button></div></>}
    </section>})}
    {!outstanding.length&&<p className="empty">No outstanding issued bills.</p>}
   </section>

   <section className="card stack-sm"><h2>Payment history</h2>
    <div className="list">{submissions.map(p=><div className="list-row" key={p.id}><span>{new Date(p.createdAt).toLocaleDateString('en-IN')} · {p.reference}{p.reviewNote?' · '+p.reviewNote:''}{p.hasReceipt&&<> · <button type="button" className="link-btn small" onClick={()=>viewReceipt(p)}>View receipt</button></>}</span><span className="row"><b className="num">{money(p.amount)}</b><StatusBadge status={p.status}/></span></div>)}</div>
    {!submissions.length&&<p className="muted">No payments submitted yet.</p>}
   </section>
   {error&&<Notice tone="bad">{error}</Notice>}{message&&<Notice tone="ok">{message}</Notice>}
  </div>
  <Modal open={!!receipt} wide title={receipt?`Receipt · ${receipt.title}`:'Receipt'} onClose={closeReceipt} footer={<button type="button" className="btn btn-primary" onClick={closeReceipt}>Close</button>}>
   {receipt&&(receipt.type.startsWith('image/')
    ? // eslint-disable-next-line @next/next/no-img-element
      <img className="receipt-img" src={receipt.url} alt={`Payment receipt ${receipt.title}`}/>
    : <iframe className="receipt-frame" src={receipt.url} title={`Payment receipt ${receipt.title}`}/>)}
  </Modal>
 </main>;
}
