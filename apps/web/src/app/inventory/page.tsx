'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { ManagerNav, Modal, Notice, PageHead } from '@/components/ui';

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';
type StockItem = {
  id: string; name: string; unit: string; quantity: string; minimumQuantity: string;
  isLowStock: boolean;
};
type Movement = {
  id: string; type: 'PURCHASE' | 'CONSUMPTION' | 'ADJUSTMENT'; quantity: string; note?: string | null;
  createdAt: string; stockItem: { id: string; name: string; unit: string };
};

export default function InventoryPage() {
  const [token, setToken] = useState('');
  const [role, setRole] = useState('');
  const [items, setItems] = useState<StockItem[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('kg');
  const [quantity, setQuantity] = useState('0');
  const [minimum, setMinimum] = useState('0');
    const [movementQty, setMovementQty] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    setToken(localStorage.getItem('messflow_access_token') || '');
    setRole(localStorage.getItem('messflow_user_role') || '');
  }, []);

  const request = useCallback(async (path: string, init: RequestInit = {}) => {
    const response = await fetch(API + path, {
      ...init,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, ...init.headers },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(Array.isArray(data.message) ? data.message.join(', ') : data.message || 'Request failed');
    return data;
  }, [token]);

  const load = useCallback(async () => {
    const [stock, history] = await Promise.all([request('/inventory'), request('/inventory/movements')]);
    setItems(stock);
    setMovements(history);
  }, [request]);

  useEffect(() => { if (token) load().catch(e => setError(e.message)); }, [token, load]);

  async function run(action: () => Promise<void>) {
    setBusy(true); setError(''); setMessage('');
    try { await action(); } catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  }

  function createItem(event: FormEvent) {
    event.preventDefault();
    return run(async () => {
      await request('/inventory', { method: 'POST', body: JSON.stringify({
        name, unit, quantity: Number(quantity), minimumQuantity: Number(minimum),
      }) });
      setName(''); setQuantity('0'); setMinimum('0');
      setMessage('Stock item added.');
      await load();
    });
  }

  const [editingItem, setEditingItem] = useState<StockItem | null>(null);
  const [draft, setDraft] = useState({ name: '', unit: '', minimum: '' });
  function editItem(item: StockItem) {
    setEditingItem(item);
    setDraft({ name: item.name, unit: item.unit, minimum: String(Number(item.minimumQuantity)) });
  }
  function saveEdit() {
    if (!editingItem) return;
    const parsedMinimum = Number(draft.minimum);
    if (!draft.name.trim() || !draft.unit.trim() || !Number.isFinite(parsedMinimum) || parsedMinimum < 0) {
      setError('Enter a valid name, unit and non-negative threshold.');
      return;
    }
    const item = editingItem;
    return run(async () => {
      await request('/inventory/' + item.id, { method: 'PATCH', body: JSON.stringify({
        name: draft.name.trim(), unit: draft.unit.trim(), minimumQuantity: parsedMinimum,
      }) });
      setEditingItem(null);
      setMessage('Stock item details updated.');
      await load();
    });
  }

  function recordMovement(item: StockItem) {
    return run(async () => {
      await request('/inventory/' + item.id + '/movements', { method: 'POST', body: JSON.stringify({
        type: 'ADJUSTMENT',
        quantity: Number(movementQty[item.id]),
      }) });
      setMovementQty(values => ({ ...values, [item.id]: '' }));
      setMessage('Stock movement recorded.');
      await load();
    });
  }

  const manager = role === 'MESS_MANAGER';
  return <main className="container page">
    <ManagerNav active="/inventory" />
    <PageHead eyebrow="Kitchen" title="Inventory & stock" lede="Only the mess contractor can add stock items and adjust their quantities. Staff and students cannot access inventory management." />
    <div className="stack">
      {error && <Notice tone="bad">{error}</Notice>}
      {message && <Notice tone="ok">{message}</Notice>}

      {manager && <form onSubmit={createItem} className="card stack-sm">
        <h2>Add stock item</h2>
        <div className="form-grid">
          <div className="field"><label htmlFor="in-name">Item name</label><input id="in-name" required maxLength={100} value={name} onChange={e => setName(e.target.value)} placeholder="Rice" /></div>
          <div className="field"><label htmlFor="in-unit">Unit</label><input id="in-unit" required maxLength={24} value={unit} onChange={e => setUnit(e.target.value)} placeholder="kg / litre / pieces" /></div>
          <div className="field"><label htmlFor="in-qty">Opening quantity</label><input id="in-qty" required type="number" min="0" step="0.001" value={quantity} onChange={e => setQuantity(e.target.value)} /></div>
          <div className="field"><label htmlFor="in-min">Low-stock threshold</label><input id="in-min" required type="number" min="0" step="0.001" value={minimum} onChange={e => setMinimum(e.target.value)} /></div>
        </div>
        <div><button className="btn btn-primary" disabled={busy}>Add item</button></div>
      </form>}

      <section className="stack-sm">
        <h2>Current stock <span className="muted small" style={{ fontFamily: 'var(--font-body)', fontWeight: 400 }}>· {items.length} items · {items.filter(i => i.isLowStock).length} low</span></h2>
        <div className="grid">
          {items.map(item => <article key={item.id} className="card stack-sm">
            <div className="row row-between"><b>{item.name}</b><span className={item.isLowStock ? 'badge badge-warn' : 'badge badge-ok'}>{item.isLowStock ? 'Low stock' : 'Healthy'}</span></div>
            <p className="stat-value num">{Number(item.quantity).toLocaleString('en-IN')} <small className="muted" style={{ fontSize: '.9rem', fontFamily: 'var(--font-body)' }}>{item.unit}</small></p>
            <p className="small muted">Minimum level: {Number(item.minimumQuantity).toLocaleString('en-IN')} {item.unit}</p>
            {manager && <div><button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => editItem(item)}>Edit item details</button></div>}
            {manager && <div className="stack-sm" style={{ borderTop: '1px solid var(--line)', paddingTop: 12 }}>
              <div className="field"><label htmlFor={`adj-${item.id}`}>Weight adjustment</label><input id={`adj-${item.id}`} type="number" required step="0.001" value={movementQty[item.id] || ''} onChange={e => setMovementQty(v => ({ ...v, [item.id]: e.target.value }))} placeholder="Use + to add, − to reduce" /></div>
              <div><button className="btn btn-primary btn-sm" disabled={busy || !movementQty[item.id] || Number(movementQty[item.id]) === 0} onClick={() => recordMovement(item)}>Save adjustment</button></div>
            </div>}
          </article>)}
        </div>
        {!items.length && <p className="empty">No stock items yet. The mess contractor can add the first item above.</p>}
      </section>

      {manager && <section className="card stack-sm">
        <h2>Recent stock movements</h2>
        {movements.length ? <div className="table-wrap"><table><thead><tr>{['Date', 'Item', 'Adjustment', 'Change', 'Note'].map(label => <th key={label}>{label}</th>)}</tr></thead>
          <tbody>{movements.map(m => <tr key={m.id}>
            <td>{new Date(m.createdAt).toLocaleString('en-IN')}</td><td>{m.stockItem.name}</td>
            <td>{m.type === 'ADJUSTMENT' ? 'Adjustment' : m.type}</td>
            <td className="num">{(m.type === 'CONSUMPTION' ? -Number(m.quantity) : Number(m.quantity)).toLocaleString('en-IN')} {m.stockItem.unit}</td>
            <td>{m.note || '—'}</td>
          </tr>)}</tbody></table></div> : <p className="empty">No movements recorded yet.</p>}
      </section>}
    </div>

    <Modal open={!!editingItem} title={`Edit ${editingItem?.name ?? 'item'}`} onClose={() => setEditingItem(null)} footer={<>
      <button className="btn btn-ghost" onClick={() => setEditingItem(null)}>Cancel</button>
      <button className="btn btn-primary" disabled={busy} onClick={saveEdit}>Save changes</button>
    </>}>
      <div className="field"><label htmlFor="ei-name">Stock item name</label><input id="ei-name" value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></div>
      <div className="field"><label htmlFor="ei-unit">Unit (kg, litre, pieces…)</label><input id="ei-unit" value={draft.unit} onChange={e => setDraft({ ...draft, unit: e.target.value })} /></div>
      <div className="field"><label htmlFor="ei-min">Low-stock threshold</label><input id="ei-min" type="number" min="0" step="0.001" value={draft.minimum} onChange={e => setDraft({ ...draft, minimum: e.target.value })} /></div>
    </Modal>
  </main>;
}
