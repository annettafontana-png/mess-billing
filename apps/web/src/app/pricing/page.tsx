'use client';

import { useEffect, useState } from 'react';
import './pricing.css';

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

  return <main className="pricing-shell">
    <header className="pricing-header"><a href="/">← MessFlow</a><nav><a href="/attendance">Attendance</a><a href="/students">Students</a><span>Pricing &amp; add-ons</span></nav></header>
    <section className="pricing-main">
      <p className="eyebrow">CONTRACTOR SETTINGS</p><h1>Meal rates &amp; add-ons</h1>
      <p className="muted">You control your mess prices. Changes apply only to your mess and are used for future meal records.</p>
      {canEdit?<><section className="pricing-card"><div className="section-title"><div><h2>Base meal rates</h2><p>Set your own price for each meal session in ₹.</p></div><span>Per student · per meal</span></div>
        <div className="rate-grid">{mealTypes.map(item=><label key={item.type}><span>{item.label}</span><small>{item.detail}</small><div className="price-input"><b>₹</b><input type="number" min="0.01" step="0.01" value={rates[item.type]} onChange={e=>changeRate(item.type,e.target.value)} placeholder="e.g. 35"/></div></label>)}</div>
        <button disabled={busy} onClick={saveRates}>{busy?'Saving…':'Save meal rates'}</button>
      </section>
      <section className="pricing-card"><div className="section-title"><div><h2>Extra items / add-ons</h2><p>Create items such as paneer, curd, extra roti or special meals.</p></div><span>Optional charges</span></div>
        <div className="addon-create"><label>Item name<input value={newName} onChange={e=>setNewName(e.target.value)} placeholder="e.g. Extra paneer"/></label><label>Price (₹)<input type="number" min="0.01" step="0.01" value={newPrice} onChange={e=>setNewPrice(e.target.value)} placeholder="40"/></label><button disabled={busy||!newName.trim()||!newPrice.trim()} onClick={createAddOn}>Add item</button></div>
        <div className="addon-list">{addOns.map(item=><article className={!item.isActive?'addon-inactive':''} key={item.id}><div className="addon-fields"><label>Item name<input value={editing[item.id]?.name??item.name} onChange={e=>setEditing(old=>({...old,[item.id]:{...old[item.id],name:e.target.value}}))}/></label><label>Price (₹)<input type="number" min="0.01" step="0.01" value={editing[item.id]?.price??String(item.price)} onChange={e=>setEditing(old=>({...old,[item.id]:{...old[item.id],price:e.target.value}}))}/></label></div><div className="addon-actions"><span>{item.isActive?'Active':'Inactive'}</span><button className="secondary" disabled={busy} onClick={()=>saveAddOn(item.id)}>Save changes</button><button className="text-button" disabled={busy} onClick={()=>toggleAddOn(item)}>{item.isActive?'Deactivate':'Activate'}</button></div></article>)}
          {!addOns.length&&<p className="empty-addons">No add-ons yet. Add the extras your mess offers.</p>}
        </div>
      </section></>:<p className="permission-note">You can view pricing, but only the mess contractor/manager can change it.</p>}
      {message&&<p className="success" role="status">{message}</p>}{error&&<p className="error" role="alert">{error}</p>}
      <p className="pricing-footnote">Price changes affect new attendance records only. Previously recorded meals keep their original saved prices.</p>
    </section>
  </main>;
}
