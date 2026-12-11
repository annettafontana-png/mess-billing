'use client';

import { ChangeEvent, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { createWorker } from 'tesseract.js';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import { ManagerNav, Modal, Notice, PageHead } from '@/components/ui';

GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'; // copied into /public by scripts/copy-pdf-worker.mjs

type Student = { name: string; rollNumber: string; roomNumber: string; phone: string; email: string };
type RosterRow = { id: string; name: string; rollNumber: string | null; roomNumber: string | null; phone?: string | null; email?: string | null };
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
  const [signedIn, setSignedIn] = useState(false);
  const [roster, setRoster] = useState<RosterRow[]>([]);
  const [rosterSearch, setRosterSearch] = useState('');
  const [editing, setEditing] = useState<RosterRow | null>(null);
  const [draft, setDraft] = useState<Student>(empty());
  const authHeader = (t: string) => ({ Authorization: `Bearer ${t.trim()}` });
  async function loadRoster(t: string) {
    if (!t.trim()) return;
    try {
      const r = await fetch(`${API}/students`, { headers: authHeader(t) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.message || 'Could not load the current roster');
      setRoster(d);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load the current roster'); }
  }
  useEffect(() => { const saved = window.localStorage.getItem('messflow_access_token'); if (saved) { setToken(saved); setSignedIn(true); void loadRoster(saved); } }, []);
  const shownRoster = useMemo(() => roster.filter(s => (s.name + ' ' + (s.rollNumber || '') + ' ' + (s.roomNumber || '')).toLowerCase().includes(rosterSearch.toLowerCase())), [roster, rosterSearch]);
  function startEdit(s: RosterRow) { setEditing(s); setDraft({ name: s.name || '', rollNumber: s.rollNumber || '', roomNumber: s.roomNumber || '', phone: s.phone || '', email: s.email || '' }); }
  async function saveEdit() {
    if (!editing) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const body = Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));
      const r = await fetch(`${API}/students/${editing.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...authHeader(token) }, body: JSON.stringify(body) });
      const d = await r.json();
      if (!r.ok) throw new Error(Array.isArray(d.message) ? d.message.join(', ') : d.message || 'Could not update student');
      setMessage(`Updated ${d.name || draft.name}.`); setEditing(null); await loadRoster(token);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not update student'); }
    finally { setBusy(false); }
  }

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
              await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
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
      setStudents([]); void loadRoster(token);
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
      setMessage(`Added ${data.name}.`); setNewStudent(empty()); void loadRoster(token);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not add student'); }
    finally { setBusy(false); }
  }

  const fieldKeys = ['name', 'rollNumber', 'roomNumber', 'phone', 'email'] as (keyof Student)[];
  const labels: Record<string, string> = { name: 'Student name', rollNumber: 'Roll no.', roomNumber: 'Room no.', phone: 'Phone', email: 'Email' };
  return <main className="container page">
    <ManagerNav active="/students" />
    <PageHead eyebrow="Student management" title="Student roster" lede="Upload the official hostel mess list as a photo, PDF or spreadsheet, check every field, and import only after you approve." action={<a className="btn btn-ghost btn-sm" href="/student-access">Student login access</a>} />
    {!signedIn && <div className="stack-sm" style={{ marginBottom: 16 }}>
      <Notice tone="info">Sign in as the mess contractor to manage the roster. <a href="/login">Sign in</a></Notice>
      <details className="card card-flat"><summary>Use an access token instead</summary>
        <div className="field" style={{ marginTop: 10 }}><label htmlFor="rt-token">Manager / staff access token</label><input id="rt-token" value={token} onChange={e => setToken(e.target.value)} onBlur={() => void loadRoster(token)} placeholder="Paste the access token returned by /api/auth/login" /></div>
      </details>
    </div>}
    <div className="stack">
      <section className="card stack-sm">
        <h2>Import from a file or camera</h2>
        <p className="muted">Photos, scanned or digital PDFs, Excel and CSV are supported. Image and PDF reading happens in your browser; rows are never saved until you approve them.</p>
        <label className={busy ? 'btn btn-primary' : 'btn btn-primary'} style={{ cursor: busy ? 'progress' : 'pointer', justifySelf: 'start' }} aria-disabled={busy}>
          {busy ? 'Processing…' : 'Choose file / Take photo'}
          <input type="file" accept="image/*,.pdf,.xlsx,.xls,.csv" capture="environment" disabled={busy} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} onChange={(e: ChangeEvent<HTMLInputElement>) => e.target.files?.[0] && extract(e.target.files[0])} />
        </label>
        {fileName && <p className="small muted">File: {fileName}</p>}
      </section>

      {message && <Notice tone="ok">{message}</Notice>}
      {error && <Notice tone="bad">{error}</Notice>}

      {students.length > 0 && <section className="card stack-sm card-rule">
        <div className="card-head"><div><h2>Review extracted rows</h2><p className="muted">{count} students detected · edit any cell before import</p></div><button className="btn btn-primary" disabled={busy} onClick={importRows}>Approve &amp; import {count}</button></div>
        <div className="table-wrap"><table><thead><tr><th>Name *</th><th>Roll no.</th><th>Room no.</th><th>Phone</th><th>Email</th><th><span className="sr-only">Remove</span></th></tr></thead><tbody>
          {students.map((row, i) => <tr key={i}>{fieldKeys.map(key => <td key={key}><input aria-label={`${labels[key]}, row ${i + 1}`} value={row[key]} onChange={e => changeRow(i, key, e.target.value)} /></td>)}<td><button className="btn btn-danger btn-sm" aria-label={`Remove row ${i + 1}`} onClick={() => setStudents(old => old.filter((_, j) => j !== i))}>Remove</button></td></tr>)}
        </tbody></table></div>
      </section>}
      {duplicates.length > 0 && <section className="card stack-sm"><h2>Skipped duplicates</h2>{duplicates.map((d, i) => <p key={i} className="small">Row {d.row}: {d.reason}</p>)}</section>}

      <section className="card stack-sm">
        <h2>Add a student</h2>
        <div className="form-grid">
          {fieldKeys.map(key => <div className="field" key={key}><label htmlFor={`ns-${key}`}>{({ name: 'Student name', rollNumber: 'Roll / enrollment number', roomNumber: 'Room number', phone: 'Phone', email: 'Email' } as Record<string, string>)[key]}</label><input id={`ns-${key}`} value={newStudent[key]} onChange={e => setNewStudent({ ...newStudent, [key]: e.target.value })} /></div>)}
        </div>
        <div><button className="btn btn-primary" disabled={busy || !newStudent.name.trim()} onClick={addOne}>Add student</button></div>
      </section>

      <section className="card stack-sm">
        <div className="card-head"><div><h2>Current roster{roster.length ? ` (${roster.length})` : ''}</h2><p className="muted">Everyone enrolled in this mess right now.</p></div>
          <div className="field" style={{ minWidth: 220 }}><label htmlFor="rs-find" className="sr-only">Search roster</label><input id="rs-find" type="search" value={rosterSearch} onChange={e => setRosterSearch(e.target.value)} placeholder="Search roll no., name or room" /></div></div>
        {shownRoster.length ? <div className="table-wrap"><table><thead><tr><th>Roll no.</th><th>Name</th><th>Room no.</th><th>Phone</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
          {shownRoster.map(s => <tr key={s.id}><td className="num">{s.rollNumber || '—'}</td><td><b>{s.name}</b>{s.email && <small>{s.email}</small>}</td><td>{s.roomNumber || '—'}</td><td>{s.phone || '—'}</td><td><button className="btn btn-ghost btn-sm" onClick={() => startEdit(s)}>Edit</button></td></tr>)}
        </tbody></table></div> : <p className="empty">{signedIn ? 'No students match yet. Import a list or add one above.' : 'Sign in to see the roster.'}</p>}
        <p className="small muted">Removing a student or moving one to another hostel or mess is not available yet because the server has no endpoint for it.</p>
      </section>
    </div>

    <Modal open={!!editing} title={`Edit ${editing?.name ?? 'student'}`} onClose={() => setEditing(null)} footer={<>
      <button className="btn btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
      <button className="btn btn-primary" disabled={busy || !draft.name.trim()} onClick={saveEdit}>{busy ? 'Saving…' : 'Save changes'}</button>
    </>}>
      {fieldKeys.map(key => <div className="field" key={key}><label htmlFor={`ed-${key}`}>{labels[key]}</label><input id={`ed-${key}`} value={draft[key]} onChange={e => setDraft({ ...draft, [key]: e.target.value })} /></div>)}
    </Modal>
  </main>;
}
