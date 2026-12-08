'use client';
import { useEffect, useMemo, useState } from 'react';
import './attendance.css';
type Student = { id:string; name:string; rollNumber:string|null; roomNumber:string|null };
type Meal = { studentId:string; type:string };
type AddOn = { id:string; name:string; price:string|number; isActive:boolean };
type Config = Record<string, Record<string, number>>;
const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';
const today = () => { const d=new Date(); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'); };
export default function AttendancePage(){
 const [token,setToken]=useState(''),[students,setStudents]=useState<Student[]>([]),[addOns,setAddOns]=useState<AddOn[]>([]);
 const [recorded,setRecorded]=useState<Set<string>>(new Set()),[selected,setSelected]=useState<Set<string>>(new Set());
 const [config,setConfig]=useState<Config>({}),[expanded,setExpanded]=useState<Set<string>>(new Set()),[extrasOnly,setExtrasOnly]=useState<Set<string>>(new Set());
 const [type,setType]=useState('BREAKFAST'),[date,setDate]=useState(today()),[search,setSearch]=useState('');
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 async function load(t:string,d:string,mealType:string){
  const headers={Authorization:'Bearer '+t};
  const results=await Promise.all([fetch(API+'/students',{headers}),fetch(API+'/meals?serviceDate='+d,{headers}),fetch(API+'/pricing',{headers})]);
  const data=await Promise.all(results.map(r=>r.json()));
  if(!results[0].ok) throw new Error(data[0].message||'Could not load students');
  if(!results[1].ok) throw new Error(data[1].message||'Could not load attendance');
  if(!results[2].ok) throw new Error(data[2].message||'Could not load add-ons');
  setStudents(data[0]); setRecorded(new Set((data[1] as Meal[]).filter(m=>m.type===mealType).map(m=>m.studentId)));
  setAddOns((data[2].addOns||[]).filter((a:AddOn)=>a.isActive)); setSelected(new Set()); setConfig({}); setExpanded(new Set()); setExtrasOnly(new Set());
 }
 useEffect(()=>{const t=window.localStorage.getItem('messflow_access_token');if(t){setToken(t);load(t,date,type).catch(e=>setError(e.message));}},[]);
 useEffect(()=>{if(token)load(token,date,type).catch(e=>setError(e.message));},[date,type]);
 const filtered=useMemo(()=>students.filter(s=>(s.name+' '+(s.rollNumber||'')+' '+(s.roomNumber||'')).toLowerCase().includes(search.toLowerCase())),[students,search]);
 const available=filtered.filter(s=>!recorded.has(s.id));
 const extras=(id:string)=>Object.entries(config[id]||{}).filter(([,q])=>q>0).map(([catalogItemId,quantity])=>({catalogItemId,quantity}));
 const toggle=(id:string)=>setSelected(old=>{const n=new Set(old);n.has(id)?n.delete(id):n.add(id);return n;});
 const quantity=(sid:string,aid:string,value:string)=>{const q=Math.max(0,Math.min(20,parseInt(value,10)||0));setConfig(old=>({...old,[sid]:{...(old[sid]||{}),[aid]:q}}));};
 async function submit(){
  if(!selected.size)return;setBusy(true);setError('');setMessage('');
  let saved=0,skipped=0;const failed:string[]=[];
  try{
   const ids=[...selected];const invalid=ids.filter(id=>extrasOnly.has(id)&&!extras(id).length);if(invalid.length){setError('Add at least one extra for every student marked Extras only.');setBusy(false);return;}const withExtras=ids.filter(id=>extras(id).length||extrasOnly.has(id)),plain=ids.filter(id=>!extras(id).length&&!extrasOnly.has(id));
   for(const id of withExtras){
    const r=await fetch(API+'/meals',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({studentId:id,type,serviceDate:date,regularMeal:!extrasOnly.has(id),addOns:extras(id)})});
    const d=await r.json();if(r.ok)saved++;else if(r.status===400&&String(d.message||'').toLowerCase().includes('already'))skipped++;else failed.push(students.find(s=>s.id===id)?.name||id);
   }
   if(plain.length){const r=await fetch(API+'/meals/bulk',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({studentIds:plain,type,serviceDate:date})});const d=await r.json();if(r.ok){saved+=Number(d.created||0);skipped+=Number(d.skipped||0);}else failed.push(...plain.map(id=>students.find(s=>s.id===id)?.name||id));}
   await load(token,date,type);
   setMessage('Saved '+saved+' attendance record(s); '+skipped+' already recorded.'+(failed.length?' Could not save: '+failed.join(', ')+'.':''));
   if(failed.length)setError('Some records were not saved. Review the listed students before retrying.');
  }catch(e){try{await load(token,date,type);}catch{}setError(e instanceof Error?e.message:'Save failed; refresh attendance before retrying.');}
  finally{setBusy(false);}
 }
 return <main className="attendance-shell">
  <header className="attendance-header"><a href="/">← MessFlow</a><nav><a href="/students">Students</a><a href="/pricing">Pricing</a><span>Attendance</span></nav></header>
  <section className="attendance-main"><p className="eyebrow">MESS OPERATIONS</p><h1>Meal attendance</h1><p className="muted">Select students served and add extras individually. Extras are charged only to the student you choose.</p>
   {!token&&<p className="notice">Sign in to mark attendance. <a href="/login">Sign in</a></p>}
   <div className="attendance-controls"><label>Service date<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label><label>Meal session<select value={type} onChange={e=>setType(e.target.value)}><option value="BREAKFAST">Breakfast</option><option value="LUNCH">Lunch</option><option value="DINNER">Dinner</option></select></label><label className="search-label">Find student<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Name, roll number or room"/></label></div>
   <div className="attendance-summary"><span><b>{recorded.size}</b> already marked</span><span><b>{selected.size}</b> selected</span><span><b>{students.length}</b> total students</span></div>
   <div className="attendance-list"><div className="attendance-list-head"><span>Students ({filtered.length})</span><button onClick={()=>setSelected(old=>old.size===available.length?new Set():new Set(available.map(s=>s.id)))} disabled={!available.length}>{selected.size===available.length&&available.length?'Clear selection':'Select all available'}</button></div>
    {filtered.map(s=><div className={recorded.has(s.id)?'attendance-student is-recorded':'attendance-student'} key={s.id}>
     <label className="attendance-row"><input type="checkbox" checked={recorded.has(s.id)||selected.has(s.id)} disabled={recorded.has(s.id)||busy} onChange={()=>toggle(s.id)}/><span className="student-info"><b>{s.name}</b><small>{[s.rollNumber,s.roomNumber?'Room '+s.roomNumber:null].filter(Boolean).join(' · ')||'No roll or room details'}</small></span><span className="attendance-status">{recorded.has(s.id)?'Recorded':'Not marked'}</span></label>
     {!recorded.has(s.id)&&selected.has(s.id)&&<div className="student-extras"><button type="button" className="extras-toggle" onClick={()=>setExpanded(old=>{const n=new Set(old);n.has(s.id)?n.delete(s.id):n.add(s.id);return n;})}>{expanded.has(s.id)?'Hide extras':'＋ Add extras'} <small>{extras(s.id).length?'Selected '+extras(s.id).length:'Optional · this student only'}</small></button>
      {expanded.has(s.id)&&<div className="extras-options"><label className="extra-option"><span><b>Student did not take regular meal</b><small>Record selected extras only; regular meal charge will be ₹0</small></span><input type="checkbox" checked={extrasOnly.has(s.id)} onChange={e=>setExtrasOnly(old=>{const n=new Set(old);e.target.checked?n.add(s.id):n.delete(s.id);return n;})} disabled={busy}/></label>{addOns.length?addOns.map(a=><label className="extra-option" key={a.id}><span>{a.name}<small>₹{Number(a.price).toFixed(2)} each</small></span><input type="number" min="0" max="20" step="1" aria-label={a.name+' quantity for '+s.name} value={config[s.id]?.[a.id]||''} onChange={e=>quantity(s.id,a.id,e.target.value)} disabled={busy}/></label>):<p className="muted">No active extras. Add them in <a href="/pricing">Pricing</a>.</p>}
       {extrasOnly.has(s.id)&&!extras(s.id).length&&<p className="error">Select at least one extra for an extras-only entry.</p>}<p className="extras-total">Extras total: ₹{extras(s.id).reduce((sum,x)=>sum+x.quantity*Number(addOns.find(a=>a.id===x.catalogItemId)?.price||0),0).toFixed(2)}</p></div>}
     </div>}
    </div>)}
    {!filtered.length&&<p className="muted empty">No students match this search.</p>}
   </div>
   {message&&<p className="success" role="status">{message}</p>}{error&&<p className="error" role="alert">{error}</p>}
   <button className="save-attendance" disabled={busy||!selected.size||!token} onClick={submit}>{busy?'Saving…':'Save attendance · '+selected.size}</button>
  </section>
 </main>;
}
