/* Client dashboard pages: home.html (overview), files.html (send files), settings.html (accounts & automations).
   Each page sets <body data-view="…"> and shares this code. */
const VIEW=document.body.dataset.view||'home';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const PN={instagram:'Instagram',facebook:'Facebook',linkedin:'LinkedIn',tiktok:'TikTok',pinterest:'Pinterest',threads:'Threads',x:'X',youtube:'YouTube'};
const api=async(p,o)=>{const r=await fetch(p,o);if(!r.ok){let m='';try{m=(await r.json()).error}catch(e){}throw new Error(m||('Error '+r.status))}return r.json()};
const img=u=>u?(/^(https?:|\/|data:)/.test(u)?u:u):'';
const when=d=>new Date(d).toLocaleString(undefined,{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
function left(d){const ms=new Date(d)-Date.now();if(ms<=0)return 'going out now';const h=Math.floor(ms/36e5),dd=Math.floor(h/24);return dd?`in ${dd}d ${h%24}h`:h?`in ${h}h ${Math.floor(ms/6e4)%60}m`:`in ${Math.max(1,Math.floor(ms/6e4))}m`}
function toast(t){const e=document.createElement('div');e.className='toast';e.textContent=t;document.body.append(e);setTimeout(()=>e.remove(),5000)}
const ME_Q=new URLSearchParams(location.search);
let me,clients=[],posts=[],inbox=[],brands={},cid;

async function boot(){
  try{me=await api('api/me')}catch(e){$('#main').innerHTML=`<p class="empty">${esc(e.message)} — <a href="signin?to=/calendar/home.html">sign in</a>.</p>`;return}
  const d=await api('api/docs?since=0&col=clients,posts,inbox,brand,company,contracts,autos,restrict,mtopics,invoices,products,events,catalog,strategy,hfiles');
  for(const r of d.docs){if(!r.data)continue;const [col]=r.path.split('/');if(col==='clients')clients.push({...r.data,id:r.path.split('/')[1]});else if(col==='posts')posts.push(r.data);else if(col==='inbox')inbox.push(r.data);else if(col==='brand')brands[r.path.split('/')[1]]=r.data;else (window.__cbDocs=window.__cbDocs||{})[r.path]=r.data}
  clients.sort((a,b)=>String(a.client).localeCompare(b.client));
  cid=me.designer?(ME_Q.get('client')||(clients[0]||{}).id):me.clientId;
  if(me.designer&&!clients.some(x=>x.id===cid)){const q=String(cid||'').toLowerCase(),f=clients.find(x=>String(x.client||'').toLowerCase()===q||String(x.id).toLowerCase()===q)||clients[0];cid=f&&f.id;const u=new URL(location);if(cid)u.searchParams.set('client',cid);history.replaceState(0,'',u)}
  if(me.designer){$('#pv').hidden=false;$('#pvSel').innerHTML=clients.map(c=>`<option value="${esc(c.id)}"${c.id===cid?' selected':''}>${esc(c.client)}</option>`).join('');
    $('#pvSel').onchange=e=>{const u=new URL(location);u.searchParams.set('client',e.target.value);u.searchParams.delete('accounts');location=u}}
  {const qq=me.designer?'?client='+encodeURIComponent(cid):'',H=(id,h)=>{const e=$(id);if(e)e.href=h};/* links a teammate can't open are already removed from the menu */H('#navCal','./#'+encodeURIComponent(cid||''));H('#navMake','make.html'+qq);H('#navBrand','brand.html'+qq);H('#navProd','products.html'+qq);H('#navEv','events.html'+qq);H('#navCat','catalog.html'+qq);H('#navDoc','documents.html'+qq);H('#navMsg','messages.html'+qq)}
  const msg=ME_Q.get('accounts');
  if(msg){const m={connected:'Connected! Your posts can now go straight to Instagram and Facebook.',cancelled:'No changes — the connection was cancelled.','no-pages':'Facebook didn’t share any Pages. Try again and tick your business Page (and its Instagram account) when Facebook asks.'}[msg]||('Something went wrong: '+msg.replace(/^error:/,''));toast(m);
    const u=new URL(location);u.searchParams.delete('accounts');history.replaceState(0,'',u)}
  render();
  if(VIEW==='home')loadOnb().then(()=>{if(ONB)render()},()=>{}); // home still works if this doesn't load
}
/* Onboarding (welcome.html): on Home until they've sent it */
let ONB=null;
async function loadOnb(){if(!cid)return;if(window.cbI18n&&cbI18n.add)cbI18n.add({'Let’s set up your brand':'Vamos a preparar tu marca','Answer the basics and drop in what you have. We organize it all.':'Responde lo básico y suelta aquí lo que tengas. Nosotros lo organizamos.','Set up your brand':'Prepara tu marca','Answer the basics and drop in your logo, photos and documents. We sort them for you.':'Responde lo básico y suelta tu logo, fotos y documentos. Nosotros los ordenamos.','Start':'Empezar'});if(!window.cbBrandFacts)await new Promise((ok,no)=>{const s=document.createElement('script');s.src='/js/cb-brandfacts.js?v=1';s.onload=ok;s.onerror=no;document.head.append(s)});const f=await cbBrandFacts.find(p=>api('api/'+p),cid);ONB=f&&f.open!==false?f:null}

const TAR=[["posts", "Posts & calendar"], ["brand", "Brand guide"], ["products", "Products"], ["events", "Events"], ["catalog", "Catalogs"], ["documents", "Documents"], ["messages", "Messages"], ["files", "Files (Business Hub)"], ["boards", "Boards (Business Hub)"], ["sales", "Sales (Business Hub)"], ["finance", "Financials (Business Hub), with studio invoices"]],tTxt=a=>Array.isArray(a)?(a.length?a.map(k=>(TAR.find(x=>x[0]===k)||[k,k])[1]).join(', '):'Nothing yet'):'Everything except Financials';
/* Business info: the business's own phone, email, WhatsApp, address and hours (saved as company/<client>, same fields as before; moved here from Documents) */
function bizCard(){if(!me.designer&&Array.isArray(me.areas)&&!me.areas.includes('documents'))return '';const co=(window.__cbDocs||{})['company/'+cid]||{},need=!co.phone||!co.email,v=k=>esc(co[k]||'');
  return `<section class="card s12" id="biz"><h2>Business info ${need?'<span class="pill">Needed</span>':''}</h2><p class="sub" style="margin:-6px 0 12px;font-size:14px">Used on your website, posts and materials. Phone and email are required.</p>
    <form id="bizF" class="bizf"><label>Business phone *<input name="phone" type="tel" autocomplete="tel" required value="${v('phone')}"></label><label>Business email *<input name="email" type="email" autocomplete="email" required value="${v('email')}"></label>
    <label>WhatsApp<input name="whatsapp" type="tel" placeholder="If it's a different number" value="${v('whatsapp')}"></label><label>Address<input name="address" autocomplete="street-address" value="${v('address')}"></label>
    <label>Hours<input name="hours" placeholder="e.g. Mon–Fri 9–6" value="${v('hours')}"></label>
    <div class="row" style="grid-column:1/-1"><button class="btn rose">Save business info</button><span class="sub" id="bizSt" role="status"></span></div></form>
    <style>.bizf{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}.bizf label{display:grid;gap:4px;font-weight:600;font-size:14px}.bizf input{font:16px Inter,system-ui,sans-serif;padding:10px 11px;border:1.5px solid var(--line);border-radius:10px;background:var(--bg);color:inherit;min-width:0}</style></section>`}
function wireBiz(){const f=$('#bizF');if(!f)return;f.onsubmit=async e=>{e.preventDefault();const st=$('#bizSt'),d={clientId:cid};for(const k of ['phone','email','whatsapp','address','hours'])d[k]=f[k].value.trim();
  st.textContent='Saving…';try{await api('api/docs/company/'+cid,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(d)});(window.__cbDocs=window.__cbDocs||{})['company/'+cid]=d;st.textContent='Saved.'}catch(x){st.textContent=x.message}}}
function teamCard(c){const P=c.people||{},R=c.teamReq||[],L=c.logins||[],main=!me.designer&&!Array.isArray(me.areas),AD=String(c.admin||L[0]||'').toLowerCase();
  return `<section class="card s12" id="team"><h2>Your team</h2><p class="sub">Everyone who can sign in to this dashboard. The admin is the studio's main contact and looks after billing, connected accounts and the team. New team members are added once your designer approves them.</p>
  ${[...L].sort((a,b)=>(b.toLowerCase()===AD)-(a.toLowerCase()===AD)).map(e=>{const p=P[e.toLowerCase()]||{};return `<div class="acct"><div class="t"><b>${esc(p.name||e)}</b>${e.toLowerCase()===String(me.email||'').toLowerCase()?' <span class="sub">(you)</span>':''} <span class="pill" style="font-size:12px;padding:2px 8px;border:1px solid var(--line);border-radius:999px">${e.toLowerCase()===AD?'Admin · main contact':'Team member'}</span><br><span class="sub">${p.name?esc(e)+' · ':''}${e.toLowerCase()===AD?'Everything, including billing':esc(tTxt(p.areas))}</span></div></div>`}).join('')}
  ${R.map(r=>`<div class="acct"><div class="t"><b>${esc(r.name||r.email)}</b> <span class="sub">· waiting for approval</span><br><span class="sub">${esc(r.email)} · ${esc(tTxt(r.areas))}</span></div>${main?`<button class="btn" data-tcx="${esc(r.email)}">Cancel</button>`:''}</div>`).join('')}
  ${main||me.designer?`<details style="margin-top:12px"><summary class="btn" style="display:inline-block;cursor:pointer;list-style:none">+ Ask to add a team member</summary><div style="display:grid;gap:10px;margin-top:12px;max-width:520px">
    <label>Name<input id="tN" placeholder="Their name"></label><label>Email<input id="tE" type="email" placeholder="name@company.com"></label>
    <fieldset style="border:0;padding:0;margin:0;display:grid;gap:6px"><legend style="font-weight:600;margin-bottom:6px">What they can open</legend><p class="sub" style="margin:0 0 6px;font-size:14px">Billing, the service agreement, connected accounts and these settings stay with you.</p><label><input type="radio" name="tM" value="all" checked> Every area except Financials (billing, accounts and the team stay with the admin)</label><label><input type="radio" name="tM" value="some"> Only these:</label>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:4px 12px;padding-left:22px">${TAR.map(([k,n])=>`<label><input type="checkbox" data-tar="${k}"> ${n}</label>`).join('')}</div></fieldset>
    <button class="btn rose" id="tGo"${me.designer?' disabled title="Clients send this. Add people from their profile in the Studio."':''}>Send request</button></div></details>`:''}</section>`}
function wireTeam(c){const go=$('#tGo');if(go)go.onclick=async()=>{const some=document.querySelector('input[name="tM"]:checked').value==='some',areas=some?[...document.querySelectorAll('[data-tar]:checked')].map(x=>x.dataset.tar):null;
    if(some&&!areas.length){toast('Tick at least one area.');return}go.disabled=true;
    try{await api('/calendar/api/team/request',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:$('#tE').value.trim(),name:$('#tN').value.trim(),areas})});
      c.teamReq=[...(c.teamReq||[]).filter(r=>r.email!==$('#tE').value.trim().toLowerCase()),{email:$('#tE').value.trim().toLowerCase(),name:$('#tN').value.trim(),areas}];toast('Sent. Your designer will approve it, then they get an email to sign in.');render()}catch(x){go.disabled=false;toast(x.message)}};
  document.querySelectorAll('[data-tcx]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await api('/calendar/api/team/cancel',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:b.dataset.tcx})});c.teamReq=(c.teamReq||[]).filter(r=>r.email!==b.dataset.tcx);render()}catch(x){b.disabled=false;toast(x.message)}})}
/* Home, "Today": posts going out today, approvals waiting, open requests, invoices due (invoices: the main person only) */
function todayCard(mine,review,due,item){const D=window.__cbDocs||{},Q=me.designer?'?client='+encodeURIComponent(cid):'',t0=new Date();t0.setHours(0,0,0,0);const t1=new Date(t0);t1.setDate(t1.getDate()+1);
  const today=mine.filter(p=>['Approved','Scheduled','Published'].includes(p.status)&&new Date(due(p))>=t0&&new Date(due(p))<t1).sort((a,b)=>new Date(due(a))-new Date(due(b)));
  const of=c=>Object.entries(D).filter(([k,v])=>k.startsWith(c+'/')&&v&&v.clientId===cid).map(([k,v])=>({...v,id:k.split('/')[1]}));
  const tickets=of('mtopics').filter(t=>!t.archived&&!t.archivedClient&&t.status!=='done'&&t.status!=='closed').sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')));
  const owner=me.designer||!Array.isArray(me.areas),inv=owner?of('invoices').filter(v=>v.status==='sent').sort((a,b)=>String(a.due||'').localeCompare(String(b.due||''))):[];
  const money=(n,c)=>{try{return new Intl.NumberFormat(undefined,{style:'currency',currency:c||'USD'}).format(n||0)}catch(e){return (c||'')+' '+(+n||0).toFixed(2)}},tot=v=>{const sub=(v.items||[]).reduce((a,i)=>a+(+i.qty||0)*(+i.price||0),0);return sub+sub*(+v.tax||0)/100};
  const late=v=>v.due&&v.due<new Date().toISOString().slice(0,10);
  const tile=(n,t,h)=>`<a class="card tile s3" href="${esc(h)}" style="text-decoration:none;color:inherit"><b>${n}</b><span>${esc(t)}</span></a>`;
  return `<section class="grp s12" aria-labelledby="td"><h2 id="td">Today</h2><div class="grid">
    ${tile(today.length,'Going out today','./#'+encodeURIComponent(cid))}${tile(review.length,'Waiting for your OK','./#'+encodeURIComponent(cid))}${tile(tickets.length,'Open requests','messages.html'+Q)}${owner?tile(inv.length,inv.some(late)?'Invoices due (one is late)':'Invoices due','documents.html'+Q+'#iv'):''}
    <section class="card s6"><h3>Today’s posts</h3><div class="list">${today.map(p=>item(p,`<span class="pill ok">${esc(new Date(due(p)).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}))}</span>`)).join('')||'<p class="empty">Nothing goes out today.</p>'}</div></section>
    <section class="card s6"><h3>Open requests${owner?' and invoices':''}</h3><div class="list">${(tickets.slice(0,4).map(t=>`<a class="post" href="messages.html${Q}#${encodeURIComponent(t.id.replace(cid+'-',''))}" style="padding:10px 14px"><div class="t"><b>${t.no?'#'+String(t.no).padStart(4,'0')+' ':''}${esc(t.name||'Request')}</b><small>${esc(({received:'Received',working:'Designing',printing:'Printing',check:'Quality check',ready:'Ready',delivered:'Delivered'})[(t.job||{}).step]||t.status||'Open')}</small></div></a>`).join('')+inv.slice(0,3).map(v=>`<a class="post" href="documents.html${Q}${Q?'&':'?'}invoice=${encodeURIComponent(v.id)}#iv" style="padding:10px 14px"><div class="t"><b>Invoice ${esc(v.number||'')}</b><small>${esc(money(tot(v),v.currency))} · due ${esc(v.due||'')}</small></div><span class="pill${late(v)?'':' ok'}">${late(v)?'Late':'Due'}</span></a>`).join(''))||'<p class="empty">No open requests'+(owner?' or invoices':'')+'.</p>'}</div></section>
  </div></section>`}
/* Settings, main person only: the activity log, export my data, delete my data */
const ACTN={viewed:'opened',downloaded:'downloaded',changed:'changed',removed:'removed',asked:'asked',cancelled:'cancelled'};
function privacyCards(c){if(!me.designer&&Array.isArray(me.areas))return '';const er=c.erase&&c.erase.status==='asked';
  return `<section class="card s12" id="activity"><details id="actFold"><summary style="cursor:pointer;list-style:none;display:flex;align-items:center;gap:8px"><h2 style="margin:0">Activity</h2><span class="sub" id="actN" style="font-size:14px"></span><svg style="margin-left:auto" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><p class="sub" style="margin:10px 0 12px;font-size:14px">What your team and the studio changed or added. Only you see this. Kept for a year.</p><div id="actList"><p class="empty">Loading…</p></div></details></section>
  <section class="card s12" id="data"><h2>Your data</h2><p class="sub" style="margin:-6px 0 12px;font-size:14px">Everything your account holds here is yours. Billing, the agreement and these options are only open to you.</p>
    <div class="acct"><div class="t"><b>Export my data</b><br><span class="sub">One file with your posts, brand guide, products, events, catalogs, documents, messages and activity, plus links to your files.</span></div><a class="btn" id="expGo" href="api/export${me.designer?'?client='+encodeURIComponent(cid):''}" download>Download</a></div>
    <div class="acct"><div class="t"><b>Delete my data</b><br><span class="sub">${er?`You asked on ${esc(new Date(c.erase.at).toLocaleDateString())}. Nothing is removed until the studio confirms it with you, and you can change your mind until then.`:'Removes your account and everything in it from the studio app. Nothing is removed straight away: the studio confirms with you first, and your data stays as it is until then.'}</span></div>${me.designer?(er?'<span class="pill">Asked</span>':''):er?'<button class="btn" id="erX">Keep my data</button>':'<button class="btn" id="erGo">Ask to delete</button>'}</div>
  </section>`}
function wirePrivacy(c){const L=$('#actList');if(!L)return;
  api('api/activity'+(me.designer?'?client='+encodeURIComponent(cid):'')).then(r=>{const all=r.items||[],it=[];
    // only edits and additions, and one line per person, action and thing per day (no "opened" entries)
    for(const x of all){if(x.act==='viewed')continue;const p=it[it.length-1];if(p&&p.who===x.who&&p.act===x.act&&p.what===x.what&&new Date(p.at).toDateString()===new Date(x.at).toDateString())continue;it.push(x)}
    const nn=$('#actN');if(nn)nn.textContent=it.length?'· '+it.length+' change'+(it.length===1?'':'s'):'';L.innerHTML=it.length?`<div class="list">${it.slice(0,60).map(x=>`<div class="post" style="padding:10px 14px"><div class="t"><b>${esc(x.who)}</b> ${esc(ACTN[x.act]||x.act)} ${esc(x.what)} <small class="sub">· ${esc(new Date(x.at).toLocaleDateString(undefined,{month:'short',day:'numeric'}))}</small></div></div>`).join('')}</div>${it.length>60?`<p class="sub" style="font-size:14px">Showing the latest 60. The export has all of it.</p>`:''}`:'<p class="empty">Nothing yet.</p>'}).catch(x=>{L.innerHTML=`<p class="empty">${esc(x.message)}</p>`});
  const ex=$('#expGo');if(ex)ex.onclick=()=>toast('Preparing your file…');
  const er=(act,msg)=>async b=>{if(act==='request'&&!(await cbConfirm('Ask to delete all your data? Download your export first if you want a copy. The studio confirms with you before anything is removed.')))return;b.disabled=true;
    try{const r=await api('api/erase',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({act})});if(act==='request')c.erase=r.erase;else delete c.erase;toast(msg);render()}catch(x){b.disabled=false;toast(x.message)}};
  const g=$('#erGo');if(g)g.onclick=()=>er('request','Sent. The studio will confirm with you before anything is removed.')(g);
  const k=$('#erX');if(k)k.onclick=()=>er('cancel','Done. Your data stays as it is.')(k)}
/* Business overview: one place for the business pages (each card opens the page that already exists) */
function growthBand(c,m,mine,posted,review,upcoming,Q){
  const D=window.__cbDocs||{},due=p=>new Date(p.dueAt||p.date),now=new Date(),mk=(y,mo)=>new Date(y,mo,1);
  const months=[...Array(6)].map((_,i)=>{const s=mk(now.getFullYear(),now.getMonth()-5+i),e=mk(s.getFullYear(),s.getMonth()+1);return{l:s.toLocaleString(undefined,{month:'short'}),n:posted.filter(p=>due(p)>=s&&due(p)<e).length}});
  const thisM=months[5].n,lastM=months[4].n,max=Math.max(1,...months.map(x=>x.n));
  const delta=thisM-lastM,dTxt=lastM||thisM?(delta>0?`Up ${delta} from last month`:delta<0?`${-delta} fewer than last month`:'Same as last month'):'Your first posts will show here';
  let streak=0;{const wk=d=>Math.floor((d-new Date(1970,0,5))/6048e5),set=new Set(posted.map(p=>wk(due(p))));let w=wk(now);if(!set.has(w))w--;while(set.has(w)){streak++;w--}}
  const nextWeek=upcoming.filter(p=>due(p)-now<7*864e5).length;
  const hasF=Object.keys(D).some(k=>k.startsWith('hfiles/'+c.id+'--')&&(D[k].items||[]).length);
  const co=D['company/'+c.id]||{},of=k=>Object.entries(D).filter(([x,v])=>x.startsWith(k+'/')&&v&&v.clientId===c.id).map(([,v])=>v),owner=me.designer||!Array.isArray(me.areas);
  const lateInv=owner?of('invoices').filter(v=>v.status==='sent'&&v.due&&v.due<now.toISOString().slice(0,10)):[],prods=of('products'),evs=of('events').filter(x=>x.start&&new Date(x.start)>now);
  const move=lateInv.length?['Settle an invoice',`Invoice ${lateInv[0].number||''} is past due.`,'documents.html'+Q+'#iv']
    :owner&&!(co.phone||co.email)?['Add your business details','Phone, email and hours appear on your catalogs, website and documents.','settings.html'+Q+'#biz']
    :!prods.length?['Add what you sell','List your products or services once and reuse them in catalogs, your website and posts.','products.html'+Q]
    :review.length?['Review your posts',`${review.length} post${review.length>1?'s are':' is'} ready. Your OK keeps the plan on schedule.`,'./#'+encodeURIComponent(c.id)]
    :c.hub&&!hasF?['Put your files in one place','Add your price lists, photos and contracts to Documents so your team finds them fast.','drive.html'+Q]
    :!evs.length?['Add your next event','Events show on your website and get their own posts and reminders.','events.html'+Q]
    :!nextWeek?['Plan the week ahead','Nothing goes out in the next 7 days.','make.html'+Q]
    :['Send fresh photos','New photos and short videos keep your brand current everywhere.','files.html'+Q];
  const fol=m.ig&&m.ig.followers!=null?Number(m.ig.followers).toLocaleString():null;
  const bars=`<svg class="gbars" viewBox="0 0 240 72" role="img" aria-label="Posts per month: ${months.map(x=>x.l+' '+x.n).join(', ')}">${months.map((x,i)=>{const h=Math.max(3,x.n/max*40);return `<rect x="${i*40+8}" y="${56-h}" width="24" height="${h}" rx="5" class="${i===5?'now':''}"/>${x.n?`<text class="v" x="${i*40+20}" y="${52-h}" text-anchor="middle">${x.n}</text>`:''}<text x="${i*40+20}" y="70" text-anchor="middle">${esc(x.l)}</text>`}).join('')}</svg>`;
  const t=(n,l,h)=>`<a href="${esc(h)}"><b>${n}</b><span>${esc(l)}</span></a>`;
  const top=`<section class="card s8 gbizc" aria-labelledby="gb"><h2 id="gb">Your business</h2><div class="gbiz">
      ${t(prods.length,prods.length===1?'Product or service':'Products and services','products.html'+Q)}${t(evs.length,'Upcoming events','events.html'+Q)}
      ${c.hub?t(Object.keys(D).filter(k=>k.startsWith('hfiles/'+c.id+'--')).length,'Folders in Documents','drive.html'+Q)+t('+','New spreadsheet','sheets.html'+Q):t(of('catalog').length,'Catalogs','catalogs.html'+Q)+t('','Brand guide','brand.html'+Q)}
</div></section>
    <section class="card s4 gmove" aria-labelledby="gm"><h2 id="gm">Your next best move</h2><b>${esc(move[0])}</b><p class="sub">${esc(move[1])}</p><a class="btn rose" href="${esc(move[2])}">${esc(move[0])}</a></section>`;
  const mkt=`<details class="card s12 fold grow" data-fold="mk"${foldOpen('mk',true)?' open':''}><summary><h2 id="gh">Marketing results</h2><svg class="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><div class="fb"><div class="gnums">
      <div><b id="fol">${fol??'—'}</b><span>Instagram followers</span></div>
      <div><b>${thisM}</b><span>Posts this month</span><small class="${delta>0?'up':''}">${esc(dTxt)}</small></div>
      <div><b>${streak}</b><span>${streak===1?'Week':'Weeks'} in a row posting</span></div>
      <div><b id="eng">${m.connected&&m.ig?'…':'—'}</b><span>Avg. likes + comments</span></div></div>${bars}</div></details>`;
  return {top,mkt};
}
function businessGrid(c,m){const D=window.__cbDocs||{},Q=me.designer?'?client='+encodeURIComponent(cid):'',has=a=>me.designer||!Array.isArray(me.areas)||me.areas.includes(a),owner=me.designer||!Array.isArray(me.areas);
  const of=col=>Object.entries(D).filter(([k,v])=>k.startsWith(col+'/')&&v&&(v.clientId===cid||k===col+'/'+cid)).map(([k,v])=>v);
  const prods=of('products').filter(p=>p.status!=='archived'),cats=of('catalog'),evs=of('events'),up=evs.filter(e=>(e.date||e.start||'')>=new Date().toISOString().slice(0,10));
  const strat=Object.entries(D).filter(([k,v])=>k.startsWith('strategy/'+cid)&&v&&v.shared).length,k=D['contracts/'+cid],inv=of('invoices').filter(v=>v.status==='sent').length,br=brands[cid]||{};
  const site=c.website||c.site||(D['company/'+cid]||{}).website||'';
  const card=(t,s,h,link)=>`<section class="card s6"><h3>${esc(t)}</h3><p class="sub" style="font-size:14px;margin:-4px 0 12px">${s}</p>${h?`<a class="btn" href="${esc(h)}"${/^https?:/.test(h)?' target="_blank" rel="noopener"':''}>${esc(link)}</a>`:''}</section>`;
  const n=(x,one,many)=>x===1?'1 '+one:x+' '+many;
  return `<div class="grid">
  ${has('products')?card('Products & services',esc(n(prods.length,'item','items'))+' listed.','products.html'+Q,'Open products'):''}
  ${has('catalog')?card('Catalogs',esc(n(cats.length,'catalog','catalogs'))+'.','catalogs.html'+Q,'Open catalogs'):''}
  ${has('events')?card('Events',esc(n(up.length,'event','events'))+' coming up.','events.html'+Q,'Open events'):''}
  ${card('Website',site?esc(String(site).replace(/^https?:\/\//,'')):'Ask your designer about your website in Messages.',site?(/^https?:/.test(site)?site:'https://'+site):(has('messages')?'messages.html'+Q:''),site?'Visit your website':'Ask in Messages')}
  ${has('brand')?card('Brand kit',`${(br.colors||[]).length?esc(n(br.colors.length,'colour','colours'))+', ':''}logos, fonts and files you can download.`,'brand.html'+Q,'Open brand guide'):''}
  ${c.hub&&has('files')?card('Files',`${Object.keys(D).filter(k=>k.startsWith('hfiles/'+cid+'--')).length||6} folders: contracts, invoices, strategy, catalogs, brand and mockups, plus your own. Spreadsheets open right here.`,'drive.html'+Q,'Open Files'):''}
  ${c.hub&&has('sales')?card('Sales','Log or import what you sell, count who you reach, and see it next to your goals.','sales.html'+Q,'Open Sales'):''}
  ${c.hub&&has('finance')?card('Financials','Income, expenses and receipts, month by month, with a file for your accountant.','finance.html'+Q,'Open Financials'):''}
  ${has('documents')?card('Documents',[strat?n(strat,'strategy','strategies'):'',owner&&k?(k.status==='signed'?'agreement signed':'agreement to sign'):'',owner?n(inv,'invoice','invoices')+' open':''].filter(Boolean).map(esc).join(' · ')||'Your business details, strategy and catalogs.','documents.html'+Q,'Open documents'):''}
  ${has('posts')?card('Insights',m.ig&&m.ig.followers!=null?esc(Number(m.ig.followers).toLocaleString())+' Instagram followers. Your numbers and goals for each post.':'Your social numbers and goals. Connect Instagram to see them.','./?view=insights'+(me.designer?'&client='+encodeURIComponent(cid)+'#'+encodeURIComponent(cid):''),'Open insights'):''}
  </div>`}
const foldOpen=(k,def)=>{try{const v=localStorage.getItem('cb-fold-'+k);return v==null?def:v==='1'}catch(e){return def}};
async function render(){
  const c=clients.find(x=>x.id===cid);
  if(!c){$('#main').innerHTML='<p class="empty">No client found.</p>';return}
  document.title=VIEW==='settings'?'Settings':VIEW==='files'?'Send files':VIEW==='business'?'Business':'Dashboard';cbApplyHub(brands[cid],c);
  const mine=posts.filter(p=>p.clientId===cid);const sent=inbox.filter(x=>x.clientId===cid).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
  const due=p=>p.dueAt||p.date;
  const review=mine.filter(p=>p.status==='For review');
  const changes=mine.filter(p=>p.status==='Changes requested');
  const upcoming=mine.filter(p=>['Approved','Scheduled'].includes(p.status)&&new Date(due(p))>Date.now()).sort((a,b)=>new Date(due(a))-new Date(due(b)));
  const month=new Date();month.setDate(1);month.setHours(0,0,0,0);
  const posted=mine.filter(p=>p.status==='Published'||Object.keys(p.published||{}).length).sort((a,b)=>new Date(due(b))-new Date(due(a)));
  const postedMonth=posted.filter(p=>new Date(due(p))>=month);
  let conn={available:false,meta:{connected:false}};try{conn=await api('api/connections/'+encodeURIComponent(cid))}catch(e){}
  const m=conn.meta||{};
  const reviewedAny=mine.some(p=>['Approved','Scheduled','Published','Changes requested'].includes(p.status));
  const steps=[
    {done:true,t:'Sign in',s:'You’re in. This dashboard is private to you and your designer.'},
    ...(ONB?[{done:!!ONB.n,t:'Set up your brand',s:'Answer the basics and drop in your logo, photos and documents. We sort them for you.',btn:ONB.n?'':`<a class="btn rose" href="welcome.html${me.designer?'?client='+encodeURIComponent(cid):''}">Start</a>`}]:[]),
    ...(()=>{const D=window.__cbDocs||{},co=D['company/'+cid]||{},k=D['contracts/'+cid],dq=me.designer?'?client='+encodeURIComponent(cid):'',out=[];
      out.push({done:!!(co.phone&&co.email),t:'Add your business phone and email',s:'We use them on your website, posts and materials.',btn:co.phone&&co.email?'':`<a class="btn rose" href="settings.html${dq}#biz">Add them</a>`});
      if(k&&(k.status==='sent'||k.status==='signed'))out.push({done:k.status==='signed',t:'Sign your service agreement',s:k.status==='signed'?'Signed — you can find it any time in Documents.':'Read it in Documents and sign when you’re ready.',btn:k.status==='signed'?'':`<a class="btn rose" href="documents.html${dq}#ag">Review and sign</a>`});
      return out})(),
    {done:!!m.connected,t:'Connect Instagram & Facebook',s:'So approved posts go out on time without anyone needing your password.',btn:m.connected?'':`<a class="btn rose" href="settings.html${me.designer?'?client='+encodeURIComponent(cid):''}#accounts">Connect</a>`},
    {done:reviewedAny,t:'Review your first posts',s:'Approve them or leave a note — your designer gets it right away.',btn:reviewedAny?'':`<a class="btn" href="./#${encodeURIComponent(cid)}">Open calendar</a>`},
    {done:!!c.autopost,t:c.autopost?'Automatic posting is on':'Automatic posting',s:c.autopost?'Approved posts publish themselves at their scheduled time.':'Your designer switches this on once your accounts are connected.'}
  ];
  const doneN=steps.filter(s=>s.done).length;
  const thumb=p=>{const x=(p.media||[])[0];return x&&x.kind!=='video'?`<img src="${esc(img(x.url))}" alt="" loading="lazy">`:'<div class="ph"></div>'};
  const item=(p,right)=>`<a class="post" href="./#${encodeURIComponent(cid)}">${thumb(p)}<div class="t"><b>${esc(p.title||'Untitled post')}</b><small>${esc((p.platforms||[]).map(k=>PN[k]||k).join(' · '))} — ${esc(when(due(p)))}</small></div>${right}</a>`;
  const pic=m.ig&&m.ig.pic||m.page&&m.page.pic||'';
  const CHEV='<svg class="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  const Q=me.designer?'?client='+encodeURIComponent(cid):'';
  const hubL=c.hub?[['sales','sales.html','Sales','<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>'],['finance','finance.html','Financials','<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>']].filter(x=>me.designer||!Array.isArray(me.areas)||me.areas.includes(x[0])).map(([,h,t,i])=>[h+Q,t,i]):[];
  const SC=[...hubL,['./#'+encodeURIComponent(cid),'Content calendar','<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'],['make.html'+Q,'Make a post','<path d="M12 5v14M5 12h14"/>'],['files.html'+Q,'Send files','<path d="M12 16V4M7 9l5-5 5 5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>'],['brand.html'+Q,'Brand guide','<path d="M12 3a9 9 0 0 0 0 18c1.4 0 2-1 2-2s-.7-1.5-.7-2.3c0-.9.8-1.7 1.7-1.7H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7.5" r="1"/><circle cx="14.5" cy="7.5" r="1"/>'],['products.html'+Q,'Products & services','<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>'],['events.html'+Q,'Events','<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 14h3v3H8z"/>']];
  if(c&&c.hub)SC.splice(4,0,['drive.html'+Q,'Documents','<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>']);if(c&&c.workshop)SC.push(['/workshop/','Workshop','<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>']);{const O=['Products & services','Events','Documents','Workshop','Brand guide','Content calendar','Make a post','Send files'];SC.sort((a,b)=>O.indexOf(a[1])-O.indexOf(b[1]))}
  let G;const top=(t,s)=>`<section class="hello"><div><h1>${esc(t)}</h1><p class="sub">${s}</p></div></section>`;
  if(VIEW==='settings'){$('#main').innerHTML=top('Settings','Your connected accounts and the automations that run for you.')+`<div class="grid">
    <section class="card s12" id="accounts"><h2>Your accounts</h2>
      ${m.connected?`<div class="acct">${pic?`<img src="${esc(pic)}" alt="" data-fb="${esc(img(c.avatar))}" onerror="this.onerror=null;if(this.dataset.fb)this.src=this.dataset.fb;else this.remove()">`:''}<div class="t"><b>${m.ig?'@'+esc(m.ig.username)+' on Instagram':'No Instagram linked'}</b><br><span class="sub">${m.via==='ig'||m.via==='uni'?'Instagram only':'Facebook Page: '+esc(m.page&&m.page.name)} · connected ${esc(new Date(m.at).toLocaleDateString())}</span></div>
        <div class="row">${(m.pages||[]).length>1?`<label>Post as <select id="pg">${m.pages.map(p=>`<option value="${esc(p.id)}"${p.id===m.pageId?' selected':''}>${esc(p.name)}${p.ig?' · @'+esc(p.ig):''}</option>`).join('')}</select></label>`:''}
        <button id="disc">Disconnect</button></div></div>`
      :`<p style="margin-top:0">Connect your business Instagram (and Facebook Page, if you have one) so approved posts can go out on schedule and you can see how they perform.</p>
        ${conn.igAvailable||conn.available?`<div class="row">${conn.igAvailable?`<a class="btn rose" data-connect href="api/connect/meta/start?via=ig&client=${encodeURIComponent(cid)}">Connect Instagram</a>`:''}${conn.available?`<a class="btn${conn.igAvailable?'':' rose'}" data-connect href="api/connect/meta/start?client=${encodeURIComponent(cid)}">Connect Instagram &amp; Facebook Page</a>`:''}</div>`:`<button class="rose" disabled aria-describedby="soon">Connect Instagram &amp; Facebook</button><p id="soon" class="sub">Almost ready — your designer is finishing the connection setup.</p>`}
        <p class="sub" id="appHelp" hidden style="font-size:14px">Did the Facebook or Instagram app open with nothing to do? Come back here and finish on a computer: <button type="button" id="copyLink">Copy link</button> <a href="mailto:?subject=${encodeURIComponent('Connect my Instagram')}&body=${encodeURIComponent(location.origin+'/calendar/settings.html?client='+cid)}">Email it to me</a></p>
        <p class="sub" style="font-size:14px">You’ll need an Instagram <b>Business or Creator</b> account.${conn.available?' Use the Facebook option only if you also post to a Facebook Page.':''}</p>`}
      <div class="lock"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
      <div>You sign in on Instagram’s or Facebook’s own page — your password never comes here, and your designer never sees it. Facebook gives this dashboard a key that can only do what you approve: post, read insights, and read and answer comments and messages, stored locked on the server. Disconnect here any time, or remove the app under Business Integrations in your Facebook settings. <a href="/privacy.html">Privacy policy</a></div></div>
    </section>
    ${bizCard()}
    <section class="card s12" id="limits"><h2>Content limits</h2><p class="sub" style="margin:-6px 0 12px;font-size:14px">Anything you don’t want in your posts. Your content plans follow these. Optional, change them any time.</p>
      ${(()=>{const R=(window.__cbDocs||{})['restrict/'+cid]||{},M=Object.fromEntries([['noFilm','I don’t want to film videos'],['noFace','Don’t show my face'],['noVoice','Don’t use my voice'],['noPersonal','Keep my personal life out'],['noKids','No children in photos or videos'],['noPolitics','No politics'],['noReligion','No religion'],['noCountries','Don’t mention countries or their hardships'],['cuba','Keep Cuban social media rules and laws in mind'],['noPrices','Don’t show prices'],['noCompetitors','Don’t mention competitors'],['noTrends','No trend sounds or dances']]),old=(R.items||[]).map(k=>M[k]).filter(Boolean),txt=[R.notes||'',...old.filter(t=>!(R.notes||'').includes(t))].filter(Boolean).join('\n');return `<textarea id="limNote" rows="5" aria-label="Anything you don’t want in your posts" placeholder="Write it in your own words, e.g. No videos of my face. Never film inside the shop. No before/after photos of customers.">${esc(txt)}</textarea>
      <div class="row" style="margin-top:10px"><button class="btn rose" id="limSave">Save limits</button><span class="sub" id="limSt"></span></div>`})()}
    </section>
    <section class="card s12" id="autos"><h2>Automations</h2><p class="sub" style="margin:-6px 0 12px;font-size:14px">Let the Studio take care of the routine. Everything it makes still comes to you and your designer as a draft first.</p>
      ${(()=>{const A=(window.__cbDocs||{})['autos/'+cid]||{};return [['eventPosts','Posts for my events','When you add an event, draft posts are made for it: an announcement, a reminder the day before and a story on the day. Written only from what you entered.'],['reminders','Remind me about posts to approve','A message when posts have waited two days for your OK.'],['monthly','Monthly report','On the 1st, a summary of last month: what was posted and what got done.']].map(([k,t,s])=>`<label class="auto"><input type="checkbox" data-auto="${k}"${A[k]?' checked':''}><span class="sw" aria-hidden="true"></span><span class="t"><b>${t}</b><small>${s}</small></span></label>`).join('')})()}<p class="sub" id="autoMsg" aria-live="polite" style="font-size:13px;margin:6px 0 0"></p></section>
    <section class="card s12" id="lang"><h2>Language</h2><p class="sub" style="margin:-6px 0 12px;font-size:14px">The language your dashboard tools show in. Your posts and messages stay as written.</p>
      <div class="row" role="radiogroup" aria-label="Language" data-noi18n>${[['en','English'],['es','Español']].map(([v,t])=>`<label class="lgopt"><input type="radio" name="lg" value="${v}"${(window.cbI18n?cbI18n.lang:'en')===v?' checked':''}> ${t}</label>`).join('')}<span class="sub" id="lgSt"></span></div>
      ${me.designer||me.testing?'<p class="sub" style="font-size:13px;margin-top:8px">Studio preview: this only changes what you see on this browser. The client picks their own.</p>':''}</section>
    <section class="card s12" id="theme"><h2>Appearance</h2><p class="sub" style="margin:-6px 0 12px;font-size:14px">Light or dark, or automatic to match your phone or computer. Saved on this device.</p>
      <div class="row" role="radiogroup" aria-label="Appearance">${[['auto','Automatic'],['light','Light'],['dark','Dark']].map(([v,t])=>`<label class="lgopt"><input type="radio" name="th" value="${v}"${(localStorage.getItem('cb-theme')||'auto')===v?' checked':''}> ${t}</label>`).join('')}</div></section>
  ${teamCard(c)}${privacyCards(c)}</div>`;wireTeam(c);wirePrivacy(c);wireBiz();
    if(!me.designer&&Array.isArray(me.areas))for(const id of ['accounts','autos']){const e=document.getElementById(id);if(e)e.innerHTML=`<h2>${id==='accounts'?'Your accounts':'Automations'}</h2><p class="sub">Only the main person on your team can change ${id==='accounts'?'connected accounts':'automations'}.</p>`}
    { const TABS=[['general','General',['biz','lang','theme','limits']],['accounts','Accounts & automations',['accounts','autos']],['team','Team',['team']],['privacy','Privacy',['activity','data']]];
      const want=new URLSearchParams(location.search).get('tab')||'general',bar=document.createElement('nav');bar.className='cbn-sub';bar.setAttribute('aria-label','Settings');bar.style.marginBottom='14px';
      const show=k=>{const ids=(TABS.find(t=>t[0]===k)||TABS[0])[2];document.querySelectorAll('#main .grid > section').forEach(x=>x.hidden=!!x.id&&!ids.includes(x.id)&&TABS.some(t=>t[2].includes(x.id)));bar.querySelectorAll('a').forEach(a=>a.toggleAttribute('aria-current',a.dataset.t===k))};
      for(const [k,t] of TABS){const a=document.createElement('a');a.href='?'+new URLSearchParams({...Object.fromEntries(new URLSearchParams(location.search)),tab:k});a.dataset.t=k;a.textContent=t;a.onclick=e=>{e.preventDefault();history.replaceState(null,'',a.href);show(k)};bar.append(a)}
      const g=document.querySelector('#main .grid');if(g){g.before(bar);show(want)} }
    document.querySelectorAll('input[name=th]').forEach(r=>r.onchange=()=>{const d=document.documentElement;if(r.value==='auto'){localStorage.removeItem('cb-theme');d.style.colorScheme='';delete d.dataset.theme}else{localStorage.setItem('cb-theme',r.value);d.style.colorScheme=r.value;d.dataset.theme=r.value}});
    document.querySelectorAll('input[name=lg]').forEach(r=>r.onchange=async()=>{const st=$('#lgSt');st.textContent=r.value==='es'?'Guardando…':'Saving…';try{await cbI18n.set(r.value,me)}catch(x){st.textContent=x.message}});}
  else if(VIEW==='business'){$('#main').innerHTML=top('Business','Your products, catalogs, events, website, brand kit, documents and numbers, all in one place.')+businessGrid(c,m);}
  else if(VIEW==='files'){$('#main').innerHTML=top('Send files','Photos, videos and new wording for upcoming posts go straight to your designer.')+`<div class="grid">
    <section class="card s12" id="send"><h2>Send us files</h2>
      <p style="margin-top:0">Share anything for upcoming posts — videos and footage, new product photos, or new wording. It goes straight to your designer.</p>
      <label class="drop2" for="sf"><b>Choose photos or videos</b><span class="sub">Or drop them here. Big video files are fine.</span></label>
      <input type="file" id="sf" multiple accept="image/*,video/*,.pdf,.heic,.mov" hidden>
      <label for="sn" style="display:block;font-weight:600;margin:14px 0 6px">New wording or notes <span class="sub" style="font-weight:400">optional</span></label>
      <textarea id="sn" rows="3" maxlength="5000" placeholder="e.g. New product name: Noche Habanera. Launch date Dec 12. Price $48."></textarea>
      <div class="row" style="margin-top:10px"><button class="rose" id="sgo">Send</button><span class="sub" id="sst" role="status"></span></div>
      <div id="sprog" class="list" style="margin-top:12px"></div>
      ${sent.length?`<h2 style="margin-top:20px;font-size:16px">Sent recently</h2><div class="list">${sent.slice(0,6).map(x=>`<div class="post" style="padding:10px 14px"><div class="t"><b>${x.kind==='note'?'Wording':esc(x.name)}</b><small>${esc(new Date(x.at).toLocaleString())}${x.kind==='note'?' — '+esc(x.text.slice(0,90)):''}</small></div><span class="pill ok">Sent</span></div>`).join('')}</div>`:''}
    </section>
  </div>`;wireSend();}
  else $('#main').innerHTML=`
  <section class="hello">${c.avatar?`<img src="${esc(img(c.avatar))}" alt="">`:''}<div><h1>Hi, ${esc(c.client)}</h1><p class="sub"><span>Here’s your business at a glance.</span> <span>${review.length?`${review.length} post${review.length>1?'s are':' is'} waiting for your OK.`:'You’re all caught up.'}</span>${upcoming[0]?` <span>${new Date(due(upcoming[0]))<=Date.now()?'Next post is going out now':`Next post goes out ${esc(left(due(upcoming[0])))}`}.</span>`:''}</p></div></section>
  <div class="grid">
    ${ONB&&!ONB.n?`<section class="card s12" id="onbCard" style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between"><div style="flex:1 1 320px"><h2 style="margin:0 0 4px">Let’s set up your brand</h2><p style="margin:0">Answer the basics and drop in what you have. We organize it all.</p></div><a class="btn rose" href="welcome.html${me.designer?'?client='+encodeURIComponent(cid):''}">Start</a></section>`:''}
    <nav class="card s12 sc" aria-label="Shortcuts">${SC.map(([h,t,ic])=>`<a href="${esc(h)}"${h==='/workshop/'?' target="_blank" rel="noopener"':''}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ic}</svg>${esc(t)}</a>`).join('')}</nav>
    ${(G=growthBand(c,m,mine,posted,review,upcoming,Q)).top}
    ${todayCard(mine,review,due,item)}
    ${G.mkt}
    ${doneN<steps.length?`<details class="card s12 fold" data-fold="gs"${foldOpen("gs",true)?" open":""}><summary><h2 id="gs">Getting started <span class="cnt">${doneN} of ${steps.length} done</span></h2>${CHEV}</summary><div class="fb"><div class="bar" role="progressbar" aria-valuenow="${doneN}" aria-valuemin="0" aria-valuemax="${steps.length}" aria-label="Setup progress"><i style="width:${doneN/steps.length*100}%"></i></div>
      <ol class="steps">${steps.map((s,i)=>`<li class="${s.done?'done':''}"><span class="n" aria-hidden="true">${s.done?'✓':i+1}</span><div class="t"><b>${esc(s.t)}${s.done?'<span class="visually-hidden"> (done)</span>':''}</b><small>${esc(s.s)}</small></div>${s.btn||''}</li>`).join('')}</ol>${doneN?`<button type="button" class="showdone" aria-expanded="false">Show finished steps (${doneN})</button>`:''}</div></details>`:''}
    <section class="grp s12" aria-labelledby="yp"><h2 id="yp">Your posts</h2><div class="grid">
    <div class="card tile s4"><b>${review.length}</b><span>To review</span></div>
    <div class="card tile s4"><b>${changes.length}</b><span>Changes in progress</span></div>
    <div class="card tile s4"><b>${upcoming.length}</b><span>Scheduled</span></div>
    <section class="card s6"><h3>Needs your OK</h3><div class="list">${review.slice(0,4).map(p=>item(p,'<span class="pill">Review</span>')).join('')+(review.length>4?`<a class="more" href="./#${encodeURIComponent(cid)}">See all ${review.length} in the calendar</a>`:'')||'<p class="empty">Nothing waiting on you.</p>'}</div></section>
    <section class="card s6"><h3>Coming up</h3><p class="sub" style="margin:-6px 0 12px;font-size:14px">Approved and on the way. Save the graphics any time if you’d rather post them yourself.</p><div class="list">${upcoming.slice(0,3).map(p=>`<div class="pw">${item(p,`<span class="pill ok">${esc(left(due(p)))}</span>`)}${cbSaveButtons(p)}</div>`).join('')||'<p class="empty">Nothing scheduled yet.</p>'}</div></section>
    </div></section>

    <details class="card s12 fold" data-fold="res"${foldOpen('res',false)?' open':''}><summary><h2>Results <span class="cnt">${posted.length} posted</span></h2>${CHEV}</summary><div class="fb grid">
    <section class="card s6"><h3>Recently posted</h3><div class="list">${posted.slice(0,5).map(p=>item(p,'<span class="pill ok">Posted</span>')).join('')||'<p class="empty">Your posted work will show up here.</p>'}</div></section>
    <section class="card s6" id="ins"><h3>Performance on Instagram</h3><div id="insb">${m.connected&&m.ig?'<p class="empty">Loading from Instagram…</p>':'<p class="empty">Connect Instagram to see likes and comments here.</p>'}</div></section>
    </div></details>
  </div>`;
  {const sd=document.querySelector('.showdone');if(sd)sd.onclick=()=>{const o=sd.getAttribute('aria-expanded')!=='true';sd.setAttribute('aria-expanded',o);sd.closest('.fb').classList.toggle('alldone',o);sd.textContent=o?'Hide finished steps':`Show finished steps (${doneN})`}}
  document.querySelectorAll('details[data-fold]').forEach(d=>d.ontoggle=()=>{try{localStorage.setItem('cb-fold-'+d.dataset.fold,d.open?'1':'0')}catch(e){}});
  document.querySelectorAll('[data-auto]').forEach(x=>x.onchange=async()=>{const d={clientId:cid};document.querySelectorAll('[data-auto]').forEach(y=>d[y.dataset.auto]=y.checked);const m=$('#autoMsg');m.textContent='Saving…';try{const r=await fetch('api/docs/autos/'+cid,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(d)});if(!r.ok)throw new Error((await r.json().catch(()=>({}))).error||'Couldn’t save');(window.__cbDocs=window.__cbDocs||{})['autos/'+cid]=d;m.textContent='Saved'}catch(e){m.textContent=e.message;x.checked=!x.checked}});
  document.querySelectorAll('[data-connect]').forEach(a=>a.onclick=async e=>{e.preventDefault();a.setAttribute('aria-busy','true');
    const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1),h=$('#appHelp');if(ios&&h)h.hidden=false;
    try{const r=await fetch(a.href+'&json=1',{credentials:'same-origin'}),d=await r.json();if(!d.url)throw new Error(d.error||'Couldn’t start');setTimeout(()=>location.assign(d.url),50)}
    catch(x){a.removeAttribute('aria-busy');toast(x.message||'Couldn’t start the connection. Try again.')}});
  const cl=$('#copyLink');if(cl)cl.onclick=async()=>{try{await navigator.clipboard.writeText(location.origin+'/calendar/settings.html?client='+cid);toast('Link copied.')}catch(x){toast(location.origin+'/calendar/settings.html?client='+cid)}};
  const disc=$('#disc');if(disc)disc.onclick=async()=>{if(!(await cbConfirm('Disconnect Instagram & Facebook? Scheduled posts won’t go out automatically until you connect again.')))return;await api('api/connections/'+encodeURIComponent(cid)+'/meta',{method:'DELETE'});toast('Disconnected.');render()};
  const pg=$('#pg');if(pg)pg.onchange=async e=>{await api('api/connections/'+encodeURIComponent(cid)+'/meta',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({pageId:e.target.value})});toast('Saved.');render()};
  if(m.connected&&m.ig&&$('#insb'))api('api/stats/'+encodeURIComponent(cid)).then(r=>{const s=r.stats;if(!s){$('#insb').innerHTML='<p class="empty">No Instagram data yet.</p>';return}
    if(s.account&&s.account.followers_count!=null)$('#fol').textContent=Number(s.account.followers_count).toLocaleString();
    {const e=$('#eng'),md=(s.media||[]).slice(0,12);if(e)e.textContent=md.length?Math.round(md.reduce((a,x)=>a+(x.like_count||0)+(x.comments_count||0),0)/md.length).toLocaleString():'—'}
    $('#insb').innerHTML=`<div class="ig">${s.media.map(x=>`<a href="${esc(x.permalink)}" target="_blank" rel="noopener" aria-label="${esc((x.caption||'Instagram post').slice(0,60))} — ${x.like_count||0} likes, ${x.comments_count||0} comments"><img src="${esc(x.thumbnail_url||x.media_url)}" alt="" loading="lazy"><span><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-3px"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg> ${x.like_count||0} &nbsp;<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-3px"><path d="M5 5h14v10H9l-4 4z"/></svg> ${x.comments_count||0}</span></a>`).join('')||'<p class="empty">No posts yet.</p>'}</div>`}).catch(e=>{$('#insb').innerHTML=`<p class="empty">Couldn’t load insights: ${esc(e.message)}</p>`});
}
cbSaveWire(id=>posts.find(x=>x.id===id));
async function wireSend(){
  const sf=$('#sf'),go=$('#sgo'),st=$('#sst'),pr=$('#sprog'),drop=document.querySelector('.drop2');let picked=[];
  const show=()=>{pr.innerHTML=picked.map((f,i)=>`<div class="post" style="padding:10px 14px"><div class="t"><b>${esc(f.name)}</b><small>${(f.size/1048576).toFixed(1)} MB</small><div class="bar" style="margin:6px 0 0"><i id="pb${i}" style="width:0"></i></div></div></div>`).join('')};
  sf.onchange=()=>{picked=[...sf.files];show()};
  drop.ondragover=e=>{e.preventDefault()};drop.ondrop=e=>{e.preventDefault();picked=[...e.dataTransfer.files];show()};
  const q=me.designer?'?client='+encodeURIComponent(cid):'';
  const put=(url,f,i)=>new Promise((res,rej)=>{const x=new XMLHttpRequest();x.open('PUT',url);x.setRequestHeader('content-type',f.type||'application/octet-stream');x.upload.onprogress=e=>{const b=$('#pb'+i);if(b&&e.total)b.style.width=(e.loaded/e.total*100)+'%'};x.onload=()=>x.status<300?res(x.responseText):rej(new Error('Upload failed ('+x.status+')'));x.onerror=()=>rej(new Error('Upload failed'));x.send(f)});
  const rec=async d=>{const id='in'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);await api('api/docs/inbox/'+id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({...d,clientId:cid})});inbox.push({...d,clientId:cid,at:new Date().toISOString()})};
  go.onclick=async()=>{const note=$('#sn').value.trim();if(!picked.length&&!note){st.textContent='Pick a file or write a note first.';return}
    go.disabled=true;let ok=0;
    const sent=[];
    for(let i=0;i<picked.length;i++){const f=picked[i];st.textContent=`Sending ${i+1} of ${picked.length}…`;
      try{let s=null;try{s=await api('api/drive/session'+q,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:f.name,type:f.type,size:f.size})})}catch(e){}
        if(s&&s.upload){const up=await put(s.upload,f,i);let dv={};try{dv=JSON.parse(up||'{}')}catch(e){}await rec({kind:'file',name:f.name,type:f.type,size:f.size,drive:'yes',driveId:dv.id||'',driveLink:dv.id?'https://drive.google.com/file/d/'+dv.id+'/view':'',text:note});sent.push({name:f.name,drive:1})}
        else{if(f.size>25*1024*1024)throw new Error(f.name+' is over 25 MB — send it through a link in the note for now.');
          const r=await fetch('api/upload'+(q?q+'&':'?')+'kind=upload&name='+encodeURIComponent(f.name),{method:'POST',headers:{'content-type':f.type||'application/octet-stream'},body:f});if(!r.ok)throw new Error((await r.json().catch(()=>({}))).error||'Upload failed');
          const u=await r.json();const b=$('#pb'+i);if(b)b.style.width='100%';await rec({kind:'file',name:f.name,type:f.type,size:f.size,url:u.url,text:note});sent.push({name:f.name,url:u.url,type:f.type||''})}
        ok++}catch(e){st.textContent=e.message;go.disabled=false;return}}
    if(note&&!picked.length)await rec({kind:'note',text:note});
    // tell the studio: a message in their thread (notifies the designer and shows in Messages)
    if(picked.length&&ok&&!me.designer){try{const mid='m'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);await api('api/docs/msgs/'+mid,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({clientId:cid,from:me.designer?'designer':'client',channel:'web',at:new Date().toISOString(),text:(ok>1?'I sent you '+ok+' files':'I sent you a file')+(note?': '+note:'')+' ('+picked.map(f=>f.name).join(', ')+')',files:sent.filter(x=>x.url)})})}catch(e){}}
    st.textContent=`Sent ✓ ${ok?ok+' file'+(ok>1?'s':''):''}${ok&&note?' and your note':note?'Your note':''} went to your designer.`;picked=[];sf.value='';$('#sn').value='';go.disabled=false;setTimeout(render,1500)};
}
boot();

// Content limits (Settings): saved per brand; the content planner never plans anything that breaks them
document.addEventListener('click',async e=>{if(e.target.id!=='limSave')return;const b=e.target,st=document.getElementById('limSt');b.disabled=true;st.textContent='Saving…';
  try{const items=[],notes=(document.getElementById('limNote').value||'').trim();
    const r=await fetch('api/docs/restrict/'+encodeURIComponent(cid),{method:'PUT',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({clientId:cid,items,notes})});if(!r.ok)throw new Error((await r.text())||r.status);
    (window.__cbDocs=window.__cbDocs||{})['restrict/'+cid]={clientId:cid,items,notes};st.textContent='Saved ✓'}catch(x){st.textContent='Couldn’t save: '+x.message}b.disabled=false});
