'use client';
import { ReactNode, useCallback, useEffect, useState } from 'react';
import { getName, getRole, getToken, signOut } from '@/lib/auth';
import { HOSTELS, MESSES, BOYS_HOSTELS, MessName, messLabel, readSelection, Selection, writeSelection } from '@/lib/pu';
import PuLogo from './PuLogo';
import { Modal } from './ui';

const ROLE_LABEL: Record<string, string> = {
  MESS_MANAGER: 'Mess Contractor', STAFF: 'Mess Staff', STUDENT: 'Student', PLATFORM_ADMIN: 'Administrator', WARDEN: 'Warden',
};

function HostelMessBadge() {
  const [selection, setSelection] = useState<Selection | null>(null);
  const [open, setOpen] = useState(false);
  const [hostel, setHostel] = useState(HOSTELS[0]);
  const [mess, setMess] = useState<MessName>('Mess A');

  const sync = useCallback(() => {
    const s = readSelection();
    setSelection(s);
    if (s) { setHostel(s.hostel); setMess(s.mess); }
  }, []);
  useEffect(() => {
    sync();
    window.addEventListener('pu:selection', sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener('pu:selection', sync); window.removeEventListener('storage', sync); };
  }, [sync]);

  return (
    <>
      <button type="button" className="hm-badge" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <span className="hm-badge-label">Hostel &amp; Mess</span>
        <strong>{selection ? messLabel(selection.hostel, selection.mess) : 'Select'}</strong>
      </button>
      <Modal
        open={open}
        title="Choose your hostel and mess"
        onClose={() => setOpen(false)}
        footer={<>
          <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={() => { writeSelection({ hostel, mess }); setOpen(false); }}>Save selection</button>
        </>}
      >
        <p className="muted">Sign-in and payment links use this selection. 8 boys hostels and 10 girls hostels, each with Mess A and Mess B.</p>
        <div className="field">
          <label htmlFor="hm-hostel">Hostel</label>
          <select id="hm-hostel" value={hostel} onChange={e => setHostel(e.target.value)}>
            <optgroup label="Boys hostels">{BOYS_HOSTELS.map(h => <option key={h} value={h}>{h}</option>)}</optgroup>
            <optgroup label="Girls hostels">{HOSTELS.filter(h => !BOYS_HOSTELS.includes(h)).map(h => <option key={h} value={h}>{h}</option>)}</optgroup>
          </select>
        </div>
        <div className="field">
          <label htmlFor="hm-mess">Mess</label>
          <select id="hm-mess" value={mess} onChange={e => setMess(e.target.value as MessName)}>
            {MESSES.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
      </Modal>
    </>
  );
}

function SessionControls() {
  const [state, setState] = useState({ token: '', role: '', name: '' });
  useEffect(() => {
    const read = () => setState({ token: getToken(), role: getRole(), name: getName() });
    read();
    window.addEventListener('pu:session', read);
    window.addEventListener('storage', read);
    return () => { window.removeEventListener('pu:session', read); window.removeEventListener('storage', read); };
  }, []);
  if (!state.token) return <a className="btn btn-gold btn-sm" href="/login">Sign in</a>;
  return (
    <div className="session">
      <span className="session-who">
        <strong>{state.name || 'Signed in'}</strong>
        <small>{ROLE_LABEL[state.role] ?? 'Account'}</small>
      </span>
      <button type="button" className="btn btn-onmaroon btn-sm" onClick={signOut}>Sign out</button>
    </div>
  );
}

export default function SiteChrome({ children }: { children: ReactNode }) {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="site-header">
        <div className="container site-header-inner">
          <a className="brand" href="/" aria-label="Panjab University Hostel Mess Management – home">
            <PuLogo size={44} />
            <span className="brand-text">
              <span className="brand-univ">Panjab University</span>
              <span className="brand-app">Hostel Mess Management</span>
            </span>
          </a>
          <div className="site-header-right">
            <HostelMessBadge />
            <SessionControls />
          </div>
        </div>
      </header>
      <div id="main">{children}</div>
      <footer className="site-footer">
        <div className="container site-footer-inner">
          <span className="brand-mini"><PuLogo size={28} /> Panjab University · Hostel Mess Management</span>
          <span>Meal records are visible to students. Every entry can be disputed within 7 days.</span>
        </div>
      </footer>
    </>
  );
}
