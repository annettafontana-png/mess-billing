'use client';
import {useCallback,useEffect,useState} from 'react';
import { ManagerNav, Notice, PageHead, StatusBadge } from '@/components/ui';
const API=process.env.NEXT_PUBLIC_API_URL??'http://localhost:4000/api';
export default function DisputesPage(){
 const [items,setItems]=useState<any[]>([]),[responses,setResponses]=useState<Record<string,string>>({}),[filter,setFilter]=useState('OPEN'),[error,setError]=useState(''),[busy,setBusy]=useState('');
 const headers=()=>({Authorization:'Bearer '+(typeof window!=='undefined'?localStorage.getItem('messflow_access_token')||'':'')});
 const load=useCallback(async()=>{const r=await fetch(API+'/disputes',{headers:headers()});const d=await r.json();if(!r.ok)throw new Error(d.message||'Could not load disputes. Sign in as mess staff.');setItems(d);},[]);
 useEffect(()=>{load().catch(e=>setError(e.message));},[load]);
 async function decide(id:string,decision:'ACCEPTED'|'REJECTED'){const response=(responses[id]||'').trim();if(response.length<3){setError('Add a response of at least 3 characters before resolving.');return;}setBusy(id);setError('');try{const r=await fetch(API+'/disputes/'+id+'/decision',{method:'PATCH',headers:{...headers(),'Content-Type':'application/json'},body:JSON.stringify({decision,response})});const d=await r.json();if(!r.ok)throw new Error(Array.isArray(d.message)?d.message.join(', '):d.message||'Could not resolve dispute');await load();}catch(e:any){setError(e.message);}finally{setBusy('');}}
 const visible=items.filter(x=>filter==='ALL'||x.status===filter);
 return <main className="container page">
  <ManagerNav active="/disputes" />
  <PageHead eyebrow="Resolution" title="Meal disputes" lede="Review student reports. Accepting a dispute voids the meal entry so it is excluded from future bill generation; rejecting it restores the confirmed meal." />
  {error && <div style={{ marginBottom: 14 }}><Notice tone="bad">{error}</Notice></div>}
  <div className="tabs" role="group" aria-label="Filter disputes" style={{ marginBottom: 16 }}>{[['OPEN', 'Pending'], ['ACCEPTED', 'Accepted'], ['REJECTED', 'Rejected'], ['ALL', 'All']].map(([x, label]) => <button key={x} className="tab" onClick={() => setFilter(x)} aria-pressed={filter === x}>{label}</button>)}</div>
  <div className="stack">
   {visible.map(d => <section key={d.id} className="card stack-sm">
    <div className="row row-between"><b>{d.student.name} · {d.student.rollNumber || 'No roll number'} · Room {d.student.roomNumber || '—'}</b><StatusBadge status={d.status} /></div>
    <p>{d.mealEntry.type} · {new Date(d.mealEntry.serviceDate).toLocaleDateString('en-IN')} · <span className="num">₹{Number(d.mealEntry.basePrice).toFixed(2)}</span>{d.mealEntry.mealTaken === false ? ' · Extras only' : ''}</p>
    {d.mealEntry.addOns?.length > 0 && <p className="small">Extras: {d.mealEntry.addOns.map((x: any) => x.itemName + ' × ' + x.quantity).join(', ')}</p>}
    <p><b>Student’s reason:</b> {d.reason}</p>
    {d.response && <p><b>Staff response:</b> {d.response}</p>}
    {d.status === 'OPEN' && <>
     <div className="field"><label htmlFor={`dr-${d.id}`}>Response to the student</label><textarea id={`dr-${d.id}`} placeholder="Explain your decision to the student (required)" rows={3} value={responses[d.id] || ''} onChange={e => setResponses(x => ({ ...x, [d.id]: e.target.value }))} /></div>
     <div className="row"><button className="btn btn-primary" disabled={busy === d.id} onClick={() => decide(d.id, 'ACCEPTED')}>Accept dispute</button><button className="btn btn-danger" disabled={busy === d.id} onClick={() => decide(d.id, 'REJECTED')}>Reject dispute</button></div>
    </>}
   </section>)}
   {!visible.length && <p className="empty">No {filter === 'ALL' ? '' : (filter === 'OPEN' ? 'pending' : filter.toLowerCase()) + ' '}disputes found.</p>}
  </div>
 </main>;
}
