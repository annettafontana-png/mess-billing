const stats = [
 { label: 'Students', value: '248', note: 'Active roster' },
 { label: 'Meals today', value: '516', note: 'All meal sessions' },
 { label: 'Open disputes', value: '03', note: 'Needs review' },
 { label: 'Month to date', value: '₹3.42L', note: 'Illustrative total' },
];
export default function Home() {
 return <main className="shell">
  <aside className="sidebar"><h2>MessFlow<span>.</span></h2><div className="mess-card"><b>SHARMA MESS</b><small>Manager workspace</small></div>
   <nav><b>Overview</b><a href="/attendance">Meal attendance</a><a href="/students">Students</a><a href="/login">Sign in</a><span>Billing &amp; payments</span><a href="/pricing">Meal rates &amp; add-ons</a><span>Inventory</span><span>Disputes</span></nav>
   <div className="profile">RS &nbsp; Rahul Sharma<small>Mess manager</small></div>
  </aside>
  <section className="content"><header><span>Workspace / Overview</span><span>Manager workspace</span></header>
   <div className="intro"><div><small>MESS MANAGEMENT</small><h1>Good afternoon, Rahul</h1><p>Here’s what’s happening at your mess today.</p></div><a className="record-link" href="/attendance">Record meals</a></div>
   <div className="stats">{stats.map(item=><article key={item.label}><small>{item.label}</small><strong>{item.value}</strong><p>{item.note}</p></article>)}</div>
   <div className="grid">
    <article className="panel"><h3>Meal attendance</h3><p>Choose a meal session and confirm students who have eaten.</p><a href="/attendance">Open live attendance →</a>
     <div className="meal-tabs"><button>Breakfast</button><button className="selected">Lunch</button><button>Dinner</button></div>
     <div className="student-row"><span><b>Aarav Sharma</b><small>CS-041 · Room 204</small></span><label><input type="checkbox" defaultChecked/> Present</label></div>
     <div className="student-row"><span><b>Meera Kapoor</b><small>EC-018 · Room 112</small></span><label><input type="checkbox"/> Present</label></div>
     <div className="student-row"><span><b>Kabir Singh</b><small>ME-072 · Room 309</small></span><label><input type="checkbox" defaultChecked/> Present</label></div>
     <button className="confirm">Review and confirm attendance</button><small className="hint">Use the live attendance page to load your roster and save records.</small>
    </article>
    <article className="panel"><h3>Stock watch</h3><p>Items close to their minimum stock level.</p>
     <div className="stock-row"><span>Rice <small>8 kg remaining</small></span><b>Low</b></div><div className="stock-row"><span>Milk <small>12 litres remaining</small></span><b>Low</b></div><div className="stock-row"><span>Onions <small>24 kg remaining</small></span><em>Healthy</em></div>
     <h3 className="subhead">Popular add-ons</h3><div className="stock-row"><span>Paneer <small>Extra portion</small></span><b>₹40</b></div><div className="stock-row"><span>Curd <small>One bowl</small></span><b>₹15</b></div>
    </article>
   </div><footer>MessFlow · Simple, transparent mess management</footer>
  </section>
 </main>;
}
