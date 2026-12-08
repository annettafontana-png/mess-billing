'use client';

import { ChangeEvent, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { createWorker } from 'tesseract.js';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import './students.css';

GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

type Student = { name: string; rollNumber: string; roomNumber: string; phone: string; email: string };
const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';
const empty = (): Student => ({ name: '', rollNumber: '', roomNumber: '', phone: '', email: '' });
const headers: Record<string, keyof Student> = {
  name: 'name', student: 'name', 'student name': 'name', roll: 'rollNumber', 'roll no': 'rollNumber', 'roll number': 'rollNumber', enrollment: 'rollNumber',
  room: 'roomNumber', 'room no': 'roomNumber', hostel: 'roomNumber', phone: 'phone', mobile: 'phone', email: 'email',
};

function normalizeHeader(value: string) { return value.toLowerCase().replace(/[._#]/g, ' ').replace(/\s+/g, ' ').trim(); }
function rowsToStudents(rows: unknown[][]): Student[] {
  if (!rows.length) return [];
  const first = rows[0].map(v => normalizeHeader(String(v ?? '')));
  const hasHeader = first.some(v => headers[v]);
  const start = hasHeader ? 1 : 0;
  const mapped = hasHeader ? first.map(v => headers[v]) : [ 'name', 'rollNumber', 'roomNumber', 'phone', 'email' ] as (keyof Student)[];
  return rows.slice(start).map(row => {
    const student = empty();
    mapped.forEach((key, i) => { if (key) student[key] = String(row[i] ?? '').trim(); });
    return student;
  }).filter(s => s.name || s.rollNumber);
}
function textToRows(text: string): Student[] {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const parsed = lines.map(line => line.includes('\t') ? line.split('\t') : line.split(/\s{2,}|\s*,\s*/));
  return rowsToStudents(parsed);
}

export default function StudentsPage() {
  const [token, setToken] = useState('');
  const [students, setStudents] = useState<Student[]>([]);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [newStudent, setNewStudent] = useState<Student>(empty());
  const [duplicates, setDuplicates] = useState<Array<{row:number;reason:string}>>([]);
  const count = useMemo(() => students.length, [students]);
  useEffect(() => { const saved = window.localStorage.getItem('messflow_access_token'); if (saved) setToken(saved); }, []);

  async function extract(file: File) {
    setBusy(true); setError(''); setMessage('Reading file…'); setFileName(file.name);
    try {
      let found: Student[] = [];
      const ext = file.name.toLowerCase().split('.').pop();
      if (['xlsx', 'xls', 'csv'].includes(ext || '')) {
        const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        found = rowsToStudents(XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false }) as unknown[][]);
      } else if (ext === 'pdf') {
        const data = new Uint8Array(await file.arrayBuffer());
        const pdf = await getDocument({ data }).promise;
        let extracted = '';
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          extracted += content.items.map((item: any) => item.str).join('  ') + '\n';
        }
        found = textToRows(extracted);
        if (!found.length) {
          const worker = await createWorker('eng');
          try {
            for (let i = 1; i <= pdf.numPages; i++) {
              const page = await pdf.getPage(i);
              const viewport = page.getViewport({ scale: 1.8 });
              const canvas = document.createElement('canvas');
              canvas.width = viewport.width; canvas.height = viewport.height;
              await page.render({ canvas: canvas as any, canvasContext: canvas.getContext('2d')!, viewport }).promise;
              const result = await worker.recognize(canvas);
              found.push(...textToRows(result.data.text));
            }
          } finally { await worker.terminate(); }
        }
      } else if (['png', 'jpg', 'jpeg', 'webp'].includes(ext || '')) {
        const worker = await createWorker('eng');
        try { const result = await worker.recognize(file); found = textToRows(result.data.text); }
        finally { await worker.terminate(); }
      } else {
        throw new Error('Supported formats: JPG, PNG, WEBP, PDF, XLSX, XLS and CSV.');
      }
      if (!found.length) throw new Error('No rows could be detected. Try a clearer photo or enter students manually.');
      setStudents(found);
      setMessage(`Extracted ${found.length} rows. Review and correct every field before importing.`);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not read this file'); }
    finally { setBusy(false); }
  }

  function changeRow(index: number, key: keyof Student, value: string) {
    setStudents(old => old.map((row, i) => i === index ? { ...row, [key]: value } : row));
  }
  async function importRows() {
    if (!token.trim()) { setError('Paste a manager/staff access token first.'); return; }
    if (!students.length) { setError('Add or extract at least one student.'); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      const response = await fetch(`${API}/students/import`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token.trim()}` },
        body: JSON.stringify({ fileName: fileName || 'manual-entry', students: students.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value.trim()]).filter(([, value]) => value))) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Import failed');
      setDuplicates(data.duplicates || []);
      setMessage(`Imported ${data.imported} students. Skipped ${data.skipped} duplicates.`);
      setStudents([]);
    } catch (e) { setError(e instanceof Error ? e.message : 'Import failed'); }
    finally { setBusy(false); }
  }
  async function addOne() {
    if (!token.trim()) { setError('Paste a manager/staff access token first.'); return; }
    setBusy(true); setError('');
    try {
      const response = await fetch(`${API}/students`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token.trim()}` }, body: JSON.stringify(Object.fromEntries(Object.entries(newStudent).map(([key, value]) => [key, value.trim()]).filter(([, value]) => value))) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Could not add student');
      setMessage(`Added ${data.name}.`); setNewStudent(empty());
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not add student'); }
    finally { setBusy(false); }
  }

  return <main className="roster-shell">
    <header className="roster-header"><a href="/">← MessFlow</a><span><a href="/student-access">Student login access</a> · Contractor workspace / Students</span></header>
    <section className="roster-main">
      <div><p className="eyebrow">STUDENT MANAGEMENT</p><h1>Student roster</h1><p className="muted">Upload a roster, extract student details, review every field and import only after approval.</p></div>
      <label className="token-label">Manager / staff access token<input value={token} onChange={e => setToken(e.target.value)} placeholder="Paste the access token returned by /api/auth/login"/></label>
      <div className="upload-card">
        <h2>Import from a file or camera</h2><p>Photos, scanned or digital PDFs, Excel and CSV are supported. Image/PDF OCR runs in your browser.</p>
        <label className="upload-button"> {busy ? 'Processing…' : 'Choose file / Take photo'} <input type="file" accept="image/*,.pdf,.xlsx,.xls,.csv" capture="environment" disabled={busy} onChange={(e: ChangeEvent<HTMLInputElement>) => e.target.files?.[0] && extract(e.target.files[0])}/></label>
      </div>
      <div className="upload-card">
        <h2>Add a student manually</h2><div className="student-form">
          {(['name','rollNumber','roomNumber','phone','email'] as (keyof Student)[]).map(key=><label key={key}>{({name:'Student name',rollNumber:'Roll / enrollment number',roomNumber:'Room number',phone:'Phone',email:'Email'} as Record<string,string>)[key]}<input value={newStudent[key]} onChange={e=>setNewStudent({...newStudent,[key]:e.target.value})}/></label>)}
        </div><button disabled={busy || !newStudent.name.trim()} onClick={addOne}>Add student</button>
      </div>
      {message && <p className="success-msg" role="status">{message}</p>}{error && <p className="error-msg" role="alert">{error}</p>}
      {students.length > 0 && <section className="upload-card"><div className="review-heading"><div><h2>Review extracted rows</h2><p>{count} students detected · edit any cell before import</p></div><button disabled={busy} onClick={importRows}>Approve &amp; import {count}</button></div>
        <div className="table-wrap"><table><thead><tr><th>Name *</th><th>Roll number</th><th>Room</th><th>Phone</th><th>Email</th><th/></tr></thead><tbody>
          {students.map((row,i)=><tr key={i}>{(['name','rollNumber','roomNumber','phone','email'] as (keyof Student)[]).map(key=><td key={key}><input aria-label={key} value={row[key]} onChange={e=>changeRow(i,key,e.target.value)}/></td>)}<td><button className="remove-row" onClick={()=>setStudents(old=>old.filter((_,j)=>j!==i))}>×</button></td></tr>)}
        </tbody></table></div>
      </section>}
      {duplicates.length > 0 && <section className="upload-card"><h2>Skipped duplicates</h2>{duplicates.map((d,i)=><p key={i}>Row {d.row}: {d.reason}</p>)}</section>}
    </section>
  </main>;
}
