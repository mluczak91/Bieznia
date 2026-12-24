// Zapis w telefonie: osoby i zdjęcia trzymamy w IndexedDB tej przeglądarki, nic nie jest nigdzie wysyłane.
// Udostępnia stronie to samo API, którego używa wersja w Claude (window.claude.use).
{
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const opened=new Promise((ok,no)=>{const r=indexedDB.open('drzewo-genealogiczne',1);
  r.onupgradeneeded=()=>{r.result.createObjectStore('docs');r.result.createObjectStore('photos')};
  r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const write=async(store,fn)=>{const t=(await opened).transaction(store,'readwrite');fn(t.objectStore(store));
  await new Promise((ok,no)=>{t.oncomplete=ok;t.onabort=t.onerror=()=>no({code:t.error?.name=='QuotaExceededError'?'quota_exceeded':'unavailable',message:String(t.error)})})};
const all=async store=>{const s=(await opened).transaction(store).objectStore(store),[k,v]=await Promise.all([req(s.getAllKeys()),req(s.getAll())]);return k.map((x,i)=>[x,v[i]])};
let docs=new Map;const urls=new Map,subs=[];
const setUrl=(id,b)=>{if(!urls.has(id))urls.set(id,URL.createObjectURL(b))};
let writes=0;
const load=async()=>{let d,n;do{n=writes;d=await all('docs')}while(n!=writes);docs=new Map(d);for(const[id,b]of await all('photos'))setUrl(id,b)};
// Wcześniejsze wersje w osobnej bazie, żeby nie ruszać głównej: przy starcie i przed każdym usunięciem osoby.
const hist=new Promise((ok,no)=>{const r=indexedDB.open('drzewo-historia',1);r.onupgradeneeded=()=>r.result.createObjectStore('v');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
hist.catch(()=>{});
const hs=async m=>(await hist).transaction('v',m).objectStore('v');
const remember=async()=>{try{const now=Object.fromEntries(docs);if(!Object.keys(now).some(k=>k.startsWith('people/')))return;
  const keys=await req((await hs('readonly')).getAllKeys()),last=keys.length?await req((await hs('readonly')).get(keys.at(-1))):null;
  if(last&&JSON.stringify(last)==JSON.stringify(now))return;const s=await hs('readwrite');await req(s.put(now,Math.max(Date.now(),(keys.at(-1)||0)+1)));for(const k of keys.slice(0,-59))s.delete(k)}catch{}};
const history_={async list(){try{const s=await hs('readonly'),[k,v]=await Promise.all([req(s.getAllKeys()),req(s.getAll())]);
    return k.map((t,i)=>({t,people:Object.entries(v[i]).filter(([x])=>x.startsWith('people/')).map(([x,d])=>[x.slice(7),[d.first,d.last].filter(Boolean).join(' ')||'Bez nazwiska'])})).reverse()}catch{return[]}},
  async get(t){try{return await req((await hs('readonly')).get(t))}catch{return null}}};
const ready=load();ready.then(remember,()=>{});
const snap=c=>{const d=[...docs].filter(([k])=>k.startsWith(c+'/')).map(([k,v])=>({id:k.slice(c.length+1),exists:true,data:()=>v}));return{docs:d,size:d.length,empty:!d.length,metadata:{fromCache:false,hasPendingWrites:false}}};
const fire=c=>subs.forEach(s=>(!c||s.c==c)&&s.f(snap(s.c)));
const ch='BroadcastChannel'in window?new BroadcastChannel('drzewo'):null; // druga otwarta karta widzi zmiany
if(ch)ch.onmessage=async()=>{await load();fire()};
const changed=k=>{ch?.postMessage(1);fire(k.split('/')[0])};
const db={doc:k=>({
    async set(d){writes++;d=JSON.parse(JSON.stringify(d));await write('docs',s=>s.put(d,k));docs.set(k,d);changed(k)},
    async delete(){await write('docs',s=>s.delete(k));docs.delete(k);changed(k)}}),
  async batch(l){l=l.map(([k,d])=>[k,d&&JSON.parse(JSON.stringify(d))]);if(l.some(([k,d])=>!d&&k.startsWith('people/')))await remember();
    writes++;await write('docs',s=>l.forEach(([k,d])=>d?s.put(d,k):s.delete(k)));
    for(const[k,d]of l)d?docs.set(k,d):docs.delete(k);ch?.postMessage(1);fire()},
  collection:c=>({onSnapshot(f){subs.push({c,f});f(snap(c));return()=>{}}})};
const assets={
  async upload(b,o={}){const id=o.id||crypto.randomUUID();await write('photos',s=>s.put(b,id)).catch(e=>{throw{code:e.code=='quota_exceeded'?'quota_or_state':'upstream_error'}});setUrl(id,b);return{id}},
  async delete(id){await write('photos',s=>s.delete(id));const u=urls.get(id);urls.delete(id);if(u)URL.revokeObjectURL(u);return{deleted:true}}};
const downloads={async save({filename,data}){const a=document.createElement('a');a.href=URL.createObjectURL(data instanceof Blob?data:new Blob([data]));a.download=filename;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},60000);return{status:'saved'}}};
let onBack=null; // przycisk Wstecz w telefonie zamyka panel zamiast całej aplikacji
addEventListener('popstate',()=>{const f=onBack;onBack=null;f?.()});
window.DRZEWO_LOCAL={history:history_,photo:id=>urls.get(id)||'data:,',back(f){if(!onBack&&history.state!='panel')history.pushState('panel','');onBack=f}};
window.claude={use:async n=>{if(n=='downloads')return downloads;try{await ready}catch{return null}return n=='db'?db:n=='assets'?assets:null}};
navigator.storage?.persist?.().catch(()=>{});
if('serviceWorker'in navigator&&location.protocol==='https:'&&location.hostname.endsWith('github.io'))navigator.serviceWorker.register('sw.js').catch(()=>{});
}
