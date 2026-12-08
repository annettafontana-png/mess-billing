'use client';

import { useEffect, useMemo, useState } from 'react';
import './attendance.css';

type Student = { id: string; name: string; rollNumber: string | null; roomNumber: string | null };
type Meal = { id: string; studentId: string; type: string; serviceDate: string };
const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';
const today = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
};

export default function AttendancePage() {
  const [token,setToken]=useState('');
  const [students,setStudents]=useState<Student[]>([]);
  const [recorded,setRecorded]=useState<Set<string>>(new Set());
  const [selected,setSelected]=useState<Set<string>>(new Set());
  const [type,setType]=useState('BREAKFAST');
  const [date,setDate]=useState(today());
  const [search,setSearch]=useState('');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');

  async function load(currentToken:string, serviceDate:string, mealType:string) {
    setError('');
    const headers={Authorization:`Bearer ${currentToken}`};
    const [sr,mr]=await Promise.all([
      fetch(`${API}/students`,{headers}),
      fetch(`${API}/meals?serviceDate=${serviceDate}`,{headers})
    ]);
    const sd=await sr.json(); const md=await mr.json();
    if(!sr.ok) throw new Error(sd.message||'Could not load students');
    if(!mr.ok) throw new Error(md.message||'Could not load attendance');
    setStudents(sd);
    const meals=(md as Meal[]).filter(m=>m.type===mealType);
    setRecorded(new Set(meals.map(m=>m.studentId)));
    setSelected(new Set());
  }

  useEffect(()=>{const saved=window.localStorage.getItem('messflow_access_token');if(saved){setToken(saved);load(saved,date,type).catch(e=>setError(e.message));}},[]);
  useEffect(()=>{if(token) load(token,date,type).catch(e=>setError(e.message));},[date,type]);

  const filtered=useMemo(()=>students.filter(s=>`${s.name} ${s.rollNumber||''} ${s.roomNumber||''}`.toLowerCase().includes(search.toLowerCase())),[students,search]);
  const available=filtered.filter(s=>!recorded.has(s.id));
  function toggle(id:string){setSelected(old=>{const next=new Set(old);next.has(id)?next.delete(id):next.add(id);return next;});}
  function selectAll(){setSelected(old=>old.size===available.length?new Set():new Set(available.map(s=>s.id)));}
  async function submit(){
    if(!token){setError('Sign in first to mark attendance.');return;}
    if(!selected.size){setError('Select at least one student.');return;}
    setBusy(true);setError('');setMessage('');
    try{
      const response=await fetch(`${API}/meals/bulk`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({studentIds:[...selected],type,serviceDate:date})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.message||'Could not save attendance');
      setMessage(`Saved attendance for ${data.created} student(s). ${data.skipped} already recorded.`);
      await load(token,date,type);
    }catch(e){setError(e instanceof Error?e.message:'Could not save attendance');}
    finally{setBusy(false);}
  }

  return <main className="attendance-shell">
    <header className="attendance-header"><a href="/">← MessFlow</a><nav><a href="/students">Students</a><span>Attendance</span></nav></header>
    <section className="attendance-main">
      <p className="eyebrow">MESS OPERATIONS</p><h1>Meal attendance</h1>
      <p className="muted">Choose a meal session, select the students who were served, and save attendance together.</p>
      {!token&&<p className="notice">No saved login token found. <a href="/login">Sign in</a>, then return here.</p>}
      <div className="attendance-controls">
        <label>Service date<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
        <label>Meal session<select value={type} onChange={e=>setType(e.target.value)}><option value="BREAKFAST">Breakfast</option><option value="LUNCH">Lunch</option><option value="DINNER">Dinner</option></select></label>
        <label className="search-label">Find student<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Name, roll number or room"/></label>
      </div>
      <div className="attendance-summary"><span><b>{recorded.size}</b> already marked</span><span><b>{selected.size}</b> selected</span><span><b>{students.length}</b> total students</span></div>
      <div className="attendance-list">
        <div className="attendance-list-head"><span>Students ({filtered.length})</span><button onClick={selectAll} disabled={!available.length}>{selected.size===available.length&&available.length?'Clear selection':'Select all available'}</button></div>
        {filtered.map(s=><label className={recorded.has(s.id)?'attendance-row is-recorded':'attendance-row'} key={s.id}>
          <input type="checkbox" checked={recorded.has(s.id)||selected.has(s.id)} disabled={recorded.has(s.id)||busy} onChange={()=>toggle(s.id)}/>
          <span className="student-info"><b>{s.name}</b><small>{[s.rollNumber,s.roomNumber? `Room ${s.roomNumber}`:null].filter(Boolean).join(' · ')||'No roll or room details'}</small></span>
          <span className="attendance-status">{recorded.has(s.id)?'Recorded':'Not marked'}</span>
        </label>)}
        {!filtered.length&&<p className="muted empty">No students match this search.</p>}
      </div>
      {message&&<p className="success" role="status">{message}</p>}{error&&<p className="error" role="alert">{error}</p>}
      <button className="save-attendance" disabled={busy||!selected.size||!token} onClick={submit}>{busy?'Saving…':`Save attendance · ${selected.size}`}</button>
    </section>
  </main>;
}
