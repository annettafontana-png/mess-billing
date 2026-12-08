'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';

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
  const [movementType, setMovementType] = useState<Record<string, Movement['type']>>({});
  const [movementQty, setMovementQty] = useState<Record<string, string>>({});
  const [movementNote, setMovementNote] = useState<Record<string, string>>({});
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

  function editItem(item: StockItem) {
    const nextName = window.prompt('Stock item name', item.name);
    if (nextName === null) return;
    const nextUnit = window.prompt('Unit (kg, litre, pieces...)', item.unit);
    if (nextUnit === null) return;
    const nextMinimum = window.prompt('Low-stock threshold', String(Number(item.minimumQuantity)));
    if (nextMinimum === null) return;
    const parsedMinimum = Number(nextMinimum);
    if (!nextName.trim() || !nextUnit.trim() || !Number.isFinite(parsedMinimum) || parsedMinimum < 0) {
      setError('Enter a valid name, unit and non-negative threshold.');
      return;
    }
    return run(async () => {
      await request('/inventory/' + item.id, { method: 'PATCH', body: JSON.stringify({
        name: nextName.trim(), unit: nextUnit.trim(), minimumQuantity: parsedMinimum,
      }) });
      setMessage('Stock item details updated.');
      await load();
    });
  }

  function recordMovement(item: StockItem) {
    return run(async () => {
      await request('/inventory/' + item.id + '/movements', { method: 'POST', body: JSON.stringify({
        type: movementType[item.id] || 'PURCHASE',
        quantity: Number(movementQty[item.id]),
        note: movementNote[item.id] || undefined,
      }) });
      setMovementQty(values => ({ ...values, [item.id]: '' }));
      setMovementNote(values => ({ ...values, [item.id]: '' }));
      setMessage('Stock movement recorded.');
      await load();
    });
  }

  const card = { border: '1px solid #e2e8f0', borderRadius: 12, padding: 16, background: '#fff' } as const;
  const field = { display: 'block', width: '100%', padding: 10, border: '1px solid #cbd5e1', borderRadius: 8, marginTop: 5 } as const;
  const button = { padding: '9px 13px', border: '1px solid #cbd5e1', borderRadius: 8, background: '#f8fafc', cursor: 'pointer' } as const;

  return <main style={{ maxWidth: 1100, margin: '28px auto', padding: 20, color: '#172438' }}>
    <a href="/">← MessFlow</a>
    <h1>Inventory &amp; stock</h1>
    <p>Track purchases, kitchen consumption and stock corrections for this mess. Staff can record movements; only the mess manager can add or edit stock items.</p>
    {error && <p role="alert" style={{ color: '#b42318' }}>{error}</p>}
    {message && <p role="status" style={{ color: '#067647' }}>{message}</p>}

    {role === 'MESS_MANAGER' && <form onSubmit={createItem} style={{ ...card, margin: '18px 0' }}>
      <h2 style={{ marginTop: 0 }}>Add stock item</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12 }}>
        <label>Item name<input required maxLength={100} value={name} onChange={e => setName(e.target.value)} placeholder="Rice" style={field} /></label>
        <label>Unit<input required maxLength={24} value={unit} onChange={e => setUnit(e.target.value)} placeholder="kg / litre / pieces" style={field} /></label>
        <label>Opening quantity<input required type="number" min="0" step="0.001" value={quantity} onChange={e => setQuantity(e.target.value)} style={field} /></label>
        <label>Low-stock threshold<input required type="number" min="0" step="0.001" value={minimum} onChange={e => setMinimum(e.target.value)} style={field} /></label>
      </div>
      <button disabled={busy} style={{ ...button, marginTop: 12 }}>Add item</button>
    </form>}

    <section style={{ margin: '20px 0' }}>
      <h2>Current stock <span style={{ fontSize: 14, fontWeight: 400 }}>· {items.length} items · {items.filter(i => i.isLowStock).length} low</span></h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 12 }}>
        {items.map(item => <article key={item.id} style={card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
            <b>{item.name}</b>
            <span style={{ color: item.isLowStock ? '#b54708' : '#067647', fontWeight: 600 }}>{item.isLowStock ? 'Low stock' : 'Healthy'}</span>
          </div>
          <p style={{ fontSize: 24, fontWeight: 700, margin: '10px 0 2px' }}>{Number(item.quantity).toLocaleString('en-IN')} <small style={{ fontSize: 13 }}>{item.unit}</small></p>
          <small>Minimum level: {Number(item.minimumQuantity).toLocaleString('en-IN')} {item.unit}</small>
          {role === 'MESS_MANAGER' && <div><button disabled={busy} onClick={() => editItem(item)} style={{ ...button, marginTop: 8 }}>Edit item details</button></div>}
          <div style={{ borderTop: '1px solid #eee', marginTop: 12, paddingTop: 12 }}>
            <label>Movement
              <select value={movementType[item.id] || 'PURCHASE'} onChange={e => setMovementType(v => ({ ...v, [item.id]: e.target.value as Movement['type'] }))} style={field}>
                <option value="PURCHASE">Purchase / stock received (+)</option>
                <option value="CONSUMPTION">Kitchen consumption (-)</option>
                <option value="ADJUSTMENT">Adjustment (+ or -)</option>
              </select>
            </label>
            <label>Quantity<input type="number" required step="0.001" value={movementQty[item.id] || ''} onChange={e => setMovementQty(v => ({ ...v, [item.id]: e.target.value }))} placeholder="Enter quantity" style={field} /></label>
            <label>Note (optional)<input maxLength={300} value={movementNote[item.id] || ''} onChange={e => setMovementNote(v => ({ ...v, [item.id]: e.target.value }))} placeholder="Supplier, meal, correction..." style={field} /></label>
            <button disabled={busy || !movementQty[item.id] || Number(movementQty[item.id]) === 0} onClick={() => recordMovement(item)} style={{ ...button, marginTop: 10 }}>Save movement</button>
          </div>
        </article>)}
      </div>
      {!items.length && <p>No stock items yet. A mess manager can add the first item above.</p>}
    </section>

    <section style={{ ...card, marginTop: 24 }}>
      <h2 style={{ marginTop: 0 }}>Recent stock movements</h2>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead><tr>{['Date','Item','Movement','Quantity','Note'].map(label => <th key={label} style={{ padding: 9, borderBottom: '1px solid #ddd' }}>{label}</th>)}</tr></thead>
          <tbody>{movements.map(m => <tr key={m.id}>
            <td style={{ padding: 9, borderBottom: '1px solid #eee' }}>{new Date(m.createdAt).toLocaleString('en-IN')}</td>
            <td style={{ padding: 9, borderBottom: '1px solid #eee' }}>{m.stockItem.name}</td>
            <td style={{ padding: 9, borderBottom: '1px solid #eee' }}>{m.type}</td>
            <td style={{ padding: 9, borderBottom: '1px solid #eee' }}>{(m.type === 'CONSUMPTION' ? -Number(m.quantity) : Number(m.quantity)).toLocaleString('en-IN')} {m.stockItem.unit}</td>
            <td style={{ padding: 9, borderBottom: '1px solid #eee' }}>{m.note || '—'}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {!movements.length && <p>No movements recorded yet.</p>}
    </section>
  </main>;
}
