'use client';
import {useEffect,useState} from 'react';
import { ManagerNav, Notice, PageHead } from '@/components/ui';
const API=process.env.NEXT_PUBLIC_API_URL??'http://localhost:4000/api';
type Student={id:string;name:string;rollNumber:string|null;email:string|null};
export default function StudentAccessPage(){
 const [token,setToken]=useState(''),[students,setStudents]=useState<Student[]>([]),[studentId,setStudentId]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 useEffect(()=>{const t=localStorage.getItem('messflow_access_token')||'';setToken(t);if(t)fetch(API+'/students',{headers:{Authorization:'Bearer '+t}}).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.message||'Could not load roster');setStudents(d);}).catch(e=>setError(e.message));},[]);
 async function submit(){setBusy(true);setError('');setMessage('');try{const r=await fetch(API+'/students/'+studentId+'/credentials',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({temporaryPassword:password})}),d=await r.json();if(!r.ok)throw new Error(d.message||'Could not update student login');setMessage('Password updated for '+d.name+'. Share the temporary password privately with the student.');setPassword('');}catch(e){setError(e instanceof Error?e.message:'Request failed');}finally{setBusy(false);}}
 return <main className="container page">
  <ManagerNav active="/students" />
  <div className="page-narrow" style={{ margin: 0, maxWidth: 680 }}>
   <PageHead eyebrow="Student management" title="Student login access" lede="Only the mess manager can set or reset student passwords. Students sign in with their hostel and mess, plus their registered email or roll number." />
   {!token && <div style={{ marginBottom: 14 }}><Notice tone="info"><a href="/login">Sign in as mess manager</a> to continue.</Notice></div>}
   <section className="card stack">
    <div className="field"><label htmlFor="sa-student">Student</label><select id="sa-student" value={studentId} onChange={e => setStudentId(e.target.value)}><option value="">Choose student</option>{students.map(s => <option key={s.id} value={s.id}>{s.name} · {s.rollNumber || s.email || s.id}</option>)}</select></div>
    <div className="field"><label htmlFor="sa-pw">Temporary password</label><input id="sa-pw" type="password" minLength={8} value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" /><small>Minimum 8 characters. Share it privately with the student.</small></div>
    <div><button className="btn btn-primary" disabled={busy || !studentId || password.length < 8} onClick={submit}>{busy ? 'Saving…' : 'Set / reset password'}</button></div>
   </section>
   <div className="stack-sm" style={{ marginTop: 14 }}>{message && <Notice tone="ok">{message}</Notice>}{error && <Notice tone="bad">{error}</Notice>}</div>
   <p style={{ marginTop: 14 }}><a href="/students">← Back to student roster</a></p>
  </div>
 </main>;
}
