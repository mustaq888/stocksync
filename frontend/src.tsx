import {useEffect,useState} from 'react';
import type {FormEvent} from 'react';
import {createRoot} from 'react-dom/client';
import './style.css';
type Item={sku:string;label:string;quantity:number};
type Movement={id:number;sku:string;delta:number;recordedAt:string};
async function request<T>(path:string, init?:RequestInit):Promise<T>{
  const response=await fetch('/api/'+path,init);
  if(!response.ok) throw Error(response.status===409?'Adjustment would put stock outside its valid range.':'Request failed ('+response.status+').');
  return response.json();
}
function App(){
  const [route,setRoute]=useState(location.hash.slice(1)||'catalog');
  const [items,setItems]=useState<Item[]>([]);
  const [history,setHistory]=useState<Movement[]>([]);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  async function refresh(){
    const [catalog,movements]=await Promise.all([request<Item[]>('items'),request<Movement[]>('movements')]);
    setItems(catalog);setHistory(movements);
  }
  useEffect(()=>{
    const navigate=()=>setRoute(location.hash.slice(1)||'catalog');
    window.addEventListener('hashchange',navigate);
    refresh().catch(e=>setError(e.message));
    return ()=>window.removeEventListener('hashchange',navigate);
  },[]);
  async function adjust(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(busy)return;
    const data=new FormData(e.currentTarget);
    setBusy(true);setError('');setNotice('');
    try{
      const balance=await request<{quantity:number}>('items/'+encodeURIComponent(String(data.get('sku')))+'/adjustments',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({delta:Number(data.get('delta'))})
      });
      setNotice('Adjustment recorded. New balance: '+balance.quantity);
      await refresh();
    }catch(e){setError(e instanceof Error?e.message:'Request failed.');}
    finally{setBusy(false);}
  }
  return <><header><strong>StockSync</strong><nav aria-label="Warehouse">{[['catalog','Stock'],['adjust','Adjust'],['history','Movements']].map(([id,label])=><a key={id} aria-current={route===id?'page':undefined} href={'#'+id}>{label}</a>)}</nav></header><main>
    {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
    {route==='catalog'&&<><h1>Stock on hand</h1><ul>{items.map(item=><li key={item.sku}><span><small>{item.sku}</small>{item.label}</span><strong>{item.quantity}</strong></li>)}</ul></>}
    {route==='adjust'&&<><h1>Adjust inventory</h1><form onSubmit={adjust}><label>SKU <select name="sku" required>{items.map(item=><option key={item.sku}>{item.sku}</option>)}</select></label><label>Quantity change <input name="delta" type="number" required min="-100000" max="100000" step="1"/></label><button disabled={busy||!items.length}>Record adjustment</button></form></>}
    {route==='history'&&<><h1>Recent movements</h1>{!history.length&&<p>No movements recorded.</p>}<ul>{history.map(row=><li key={row.id}><span>{row.sku}<small>{new Date(row.recordedAt).toLocaleString()}</small></span><strong>{row.delta>0?'+':''}{row.delta}</strong></li>)}</ul></>}
    {!['catalog','adjust','history'].includes(route)&&<h1>Page unavailable</h1>}
  </main></>;
}
createRoot(document.getElementById('root')!).render(<App/>);
