import {useEffect,useState} from 'react';
import type {FormEvent} from 'react';
import {createRoot} from 'react-dom/client';
import './style.css';
type Item={sku:string;label:string;quantity:number};
type Movement={id:number;sku:string;delta:number;recordedAt:string};
const demo = new URLSearchParams(location.search).get('demo') === '1';
const hostedLogin = import.meta.env.VITE_REQUIRE_AUTH === 'true';
const sampleItems: Item[] = [
  {sku:'BIN-104',label:'Stackable bin',quantity:24},
  {sku:'LBL-230',label:'Thermal labels',quantity:8},
];
const sampleHistory: Movement[] = [
  {id:1,sku:'BIN-104',delta:4,recordedAt:'2026-12-31T09:30:00Z'},
];

class AuthorizationError extends Error {}

async function request<T>(path:string, credentials:string, init?:RequestInit):Promise<T>{
  const response=await fetch('/api/'+path,{
    ...init,
    headers:{...init?.headers,...(credentials && {Authorization:credentials})},
  });
  if(response.status===401) throw new AuthorizationError('Check the warehouse password.');
  if(!response.ok) throw Error(response.status===409?'Adjustment would put stock outside its valid range.':'Request failed ('+response.status+').');
  return response.json();
}
function App(){
  const [route,setRoute]=useState(location.hash.slice(1)||'catalog');
  const [items,setItems]=useState<Item[]>(demo ? sampleItems : []);
  const [history,setHistory]=useState<Movement[]>(demo ? sampleHistory : []);
  const [credentials,setCredentials]=useState('');
  const [requiresLogin,setRequiresLogin]=useState(!demo && hostedLogin);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  async function refresh(auth: string){
    const [catalog,movements]=await Promise.all([request<Item[]>('items',auth),request<Movement[]>('movements',auth)]);
    setItems(catalog);setHistory(movements);
  }
  useEffect(()=>{
    const navigate=()=>setRoute(location.hash.slice(1)||'catalog');
    window.addEventListener('hashchange',navigate);
    if (!demo && !hostedLogin) {
      refresh('').catch(e=>{
        if (e instanceof AuthorizationError) setRequiresLogin(true);
        else setError(e.message);
      });
    }
    return ()=>window.removeEventListener('hashchange',navigate);
  },[]);
  async function signIn(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const password=String(new FormData(e.currentTarget).get('password'));
    const bytes=new TextEncoder().encode('operator:'+password);
    const auth='Basic '+btoa(Array.from(bytes,byte=>String.fromCharCode(byte)).join(''));
    setBusy(true);
    setError('');
    try {
      await refresh(auth);
      setCredentials(auth);
      setRequiresLogin(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  async function adjust(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(busy)return;
    const data=new FormData(e.currentTarget);
    setBusy(true);setError('');setNotice('');
    try{
      const balance=await request<{quantity:number}>('items/'+encodeURIComponent(String(data.get('sku')))+'/adjustments',credentials,{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({delta:Number(data.get('delta'))})
      });
      setNotice('Adjustment recorded. New balance: '+balance.quantity);
      await refresh(credentials);
    }catch(e){setError(e instanceof Error?e.message:'Request failed.');}
    finally{setBusy(false);}
  }
  if(requiresLogin) return <main>
    <h1>StockSync warehouse</h1>
    <form onSubmit={signIn}>
      <label>Warehouse password<input name="password" type="password" autoComplete="current-password" required /></label>
      <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form>
    <p><a href="?demo=1">Explore the public demo</a></p>
    {error && <p role="alert">{error}</p>}
  </main>;

  return <><header><strong>StockSync</strong><nav aria-label="Warehouse">{[['catalog','Stock'],['adjust','Adjust'],['history','Movements']].filter(([id])=>!demo||id!=='adjust').map(([id,label])=><a key={id} aria-current={route===id?'page':undefined} href={'#'+id}>{label}</a>)}</nav>{demo && <a href="./">Workspace sign-in</a>}</header><main>
    {demo && <p>Public demo · Read-only sample data</p>}
    {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
    {(route==='catalog'||(demo&&route==='adjust'))&&<><h1>Stock on hand</h1><ul>{items.map(item=><li key={item.sku}><span><small>{item.sku}</small>{item.label}</span><strong>{item.quantity}</strong></li>)}</ul></>}
    {!demo&&route==='adjust'&&<><h1>Adjust inventory</h1><form onSubmit={adjust}><label>SKU <select name="sku" required>{items.map(item=><option key={item.sku}>{item.sku}</option>)}</select></label><label>Quantity change <input name="delta" type="number" required min="-100000" max="100000" step="1"/></label><button disabled={busy||!items.length}>Record adjustment</button></form></>}
    {route==='history'&&<><h1>Recent movements</h1>{!history.length&&<p>No movements recorded.</p>}<ul>{history.map(row=><li key={row.id}><span>{row.sku}<small>{new Date(row.recordedAt).toLocaleString()}</small></span><strong>{row.delta>0?'+':''}{row.delta}</strong></li>)}</ul></>}
    {!['catalog','adjust','history'].includes(route)&&<h1>Page unavailable</h1>}
  </main></>;
}
createRoot(document.getElementById('root')!).render(<App/>);
