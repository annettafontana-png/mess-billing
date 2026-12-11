'use client';

import { useEffect, useState } from 'react';
import { ManagerNav, Notice, PageHead, StatusBadge } from '@/components/ui';

type MealType = 'BREAKFAST' | 'LUNCH' | 'DINNER';
type Rate = { id?: string; type: MealType; unitPrice: string | number; isActive?: boolean };
type AddOn = { id: string; name: string; price: string | number; isActive: boolean };
const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';
const mealTypes: { type: MealType; label: string; detail: string }[] = [
  { type: 'BREAKFAST', label: 'Breakfast', detail: 'Morning meal' },
  { type: 'LUNCH', label: 'Lunch', detail: 'Afternoon meal' },
  { type: 'DINNER', label: 'Dinner', detail: 'Evening meal' },
];

export default function PricingPage() {
  const [token,setToken]=useState('');
  const [rates,setRates]=useState<Record<MealType,string>>({BREAKFAST:'',LUNCH:'',DINNER:''});
  const [addOns,setAddOns]=useState<AddOn[]>([]);
  const [newName,setNewName]=useState('');
  const [newPrice,setNewPrice]=useState('');
  const [editing,setEditing]=useState<Record<string,{name:string;price:string}>>({});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [canEdit,setCanEdit]=useState(true);

  async function load(auth:string) {
    const response=await fetch(`${API}/pricing`,{headers:{Authorization:`Bearer ${auth}`}});
    const data=await response.json();
    if(!response.ok) throw new Error(data.message||'Could not load pricing');
    const next:Record<MealType,string>={BREAKFAST:'',LUNCH:'',DINNER:''};
    (data.rates as Rate[]).forEach(rate=>{next[rate.type]=String(rate.unitPrice);});
    setRates(next);setAddOns(data.addOns);
    setEditing(Object.fromEntries((data.addOns as AddOn[]).map(x=>[x.id,{name:x.name,price:String(x.price)}])));
  }
  useEffect(()=>{
    const saved=window.localStorage.getItem('messflow_access_token');
    const role=window.localStorage.getItem('messflow_user_role');
    if(saved){setToken(saved);setCanEdit(!role||role==='MESS_MANAGER');load(saved).catch(e=>setError(e.message));}
    else setError('Sign in with your contractor/manager account to configure prices.');
  },[]);
  function changeRate(type:MealType,value:string){setRates(old=>({...old,[type]:value}));}
  async function request(path:string,method:string,body:unknown){
    const response=await fetch(`${API}${path}`,{method,headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify(body)});
    const data=await response.json();
    if(!response.ok)throw new Error(Array.isArray(data.message)?data.message.join(', '):data.message||'Request failed');
    return data;
  }
  async function saveRates(){
    setBusy(true);setError('');setMessage('');
    try{
      const payload=mealTypes.filter(x=>rates[x.type].trim()).map(x=>({type:x.type,unitPrice:Number(rates[x.type])}));
      if(!payload.length)throw new Error('Enter at least one meal price.');
      if(payload.some(x=>!Number.isFinite(x.unitPrice)||x.unitPrice<=0))throw new Error('Enter a valid price greater than zero.');
      await request('/pricing/rates','PUT',{rates:payload});
      setMessage('Meal prices saved. New attendance records will use these rates.');
      await load(token);
    }catch(e){setError(e instanceof Error?e.message:'Could not save meal prices');}
    finally{setBusy(false);}
  }
  async function createAddOn(){
    setBusy(true);setError('');setMessage('');
    try{
      if(!newName.trim()||!newPrice.trim())throw new Error('Enter an add-on name and price.');
      await request('/pricing/addons','POST',{name:newName.trim(),price:Number(newPrice)});
      setNewName('');setNewPrice('');setMessage('Add-on created.');await load(token);
    }catch(e){setError(e instanceof Error?e.message:'Could not create add-on');}
    finally{setBusy(false);}
  }
  async function saveAddOn(id:string){
    const item=editing[id];if(!item)return;
    setBusy(true);setError('');setMessage('');
    try{
      if(!item.name.trim()||!Number.isFinite(Number(item.price))||Number(item.price)<=0)throw new Error('Enter a valid name and price.');
      await request(`/pricing/addons/${id}`,'PATCH',{name:item.name.trim(),price:Number(item.price)});
      setMessage('Add-on updated.');await load(token);
    }catch(e){setError(e instanceof Error?e.message:'Could not update add-on');}
    finally{setBusy(false);}
  }
  async function toggleAddOn(item:AddOn){
    setBusy(true);setError('');setMessage('');
    try{await request(`/pricing/addons/${item.id}`,'PATCH',{isActive:!item.isActive});setMessage(item.isActive?'Add-on deactivated.':'Add-on activated.');await load(token);}
    catch(e){setError(e instanceof Error?e.message:'Could not update add-on');}
    finally{setBusy(false);}
  }

  return <main className="container page">
    <ManagerNav active="/pricing" />
    <PageHead eyebrow="Contractor settings" title="Meal rates & add-ons" lede="You control your mess prices. Changes apply only to your mess and are used for future meal records." />
    {error && <div style={{ marginBottom: 14 }}><Notice tone="bad">{error}</Notice></div>}
    {message && <div style={{ marginBottom: 14 }}><Notice tone="ok">{message}</Notice></div>}
    {canEdit ? <div className="stack">
      <section className="card stack-sm">
        <div className="card-head"><div><h2>Base meal rates</h2><p className="muted">Set your own price for each meal session in ₹.</p></div><span className="badge badge-neutral">Per student · per meal</span></div>
        <div className="grid grid-sm">{mealTypes.map(item => <div className="field" key={item.type}>
          <label htmlFor={`rate-${item.type}`}>{item.label} <small>· {item.detail}</small></label>
          <div className="price-input"><b>₹</b><input id={`rate-${item.type}`} type="number" min="0.01" step="0.01" value={rates[item.type]} onChange={e => changeRate(item.type, e.target.value)} placeholder="e.g. 35" /></div>
        </div>)}</div>
        <div><button className="btn btn-primary" disabled={busy} onClick={saveRates}>{busy ? 'Saving…' : 'Save meal rates'}</button></div>
      </section>

      <section className="card stack-sm">
        <div className="card-head"><div><h2>Extra items / add-ons</h2><p className="muted">Create items such as paneer, sweet, curd, extra roti or special meals.</p></div><span className="badge badge-neutral">Optional charges</span></div>
        <div className="form-grid">
          <div className="field"><label htmlFor="ao-name">Item name</label><input id="ao-name" value={newName} onChange={e => setNewName(e.target.value)} placeholder="e.g. Extra paneer" /></div>
          <div className="field"><label htmlFor="ao-price">Price (₹)</label><div className="price-input"><b>₹</b><input id="ao-price" type="number" min="0.01" step="0.01" value={newPrice} onChange={e => setNewPrice(e.target.value)} placeholder="40" /></div></div>
          <div><button className="btn btn-primary" disabled={busy || !newName.trim() || !newPrice.trim()} onClick={createAddOn}>Add item</button></div>
        </div>
        <hr className="sep" />
        <div className="list">{addOns.map(item => <div className="list-row" key={item.id} style={item.isActive ? undefined : { opacity: .7 }}>
          <div className="form-grid" style={{ flex: 1, minWidth: 260 }}>
            <div className="field"><label htmlFor={`an-${item.id}`}>Item name</label><input id={`an-${item.id}`} value={editing[item.id]?.name ?? item.name} onChange={e => setEditing(old => ({ ...old, [item.id]: { ...old[item.id], name: e.target.value } }))} /></div>
            <div className="field"><label htmlFor={`ap-${item.id}`}>Price (₹)</label><input id={`ap-${item.id}`} type="number" min="0.01" step="0.01" value={editing[item.id]?.price ?? String(item.price)} onChange={e => setEditing(old => ({ ...old, [item.id]: { ...old[item.id], price: e.target.value } }))} /></div>
          </div>
          <div className="row"><span className={item.isActive ? 'badge badge-ok' : 'badge badge-neutral'}>{item.isActive ? 'Active' : 'Inactive'}</span><button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => saveAddOn(item.id)}>Save changes</button><button className="link-btn" disabled={busy} onClick={() => toggleAddOn(item)}>{item.isActive ? 'Deactivate' : 'Activate'}</button></div>
        </div>)}</div>
        {!addOns.length && <p className="empty">No add-ons yet. Add the extras your mess offers.</p>}
      </section>
    </div> : <Notice tone="info">You can view pricing, but only the mess contractor/manager can change it.</Notice>}
    <p className="small muted" style={{ marginTop: 16 }}>Price changes affect new attendance records only. Previously recorded meals keep their original saved prices.</p>
  </main>;
}
