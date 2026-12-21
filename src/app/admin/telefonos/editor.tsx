"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
type Row={phone:string;label:string};
async function call(method:string,data?:unknown){
  const r=await fetch("/api/v1/admin/phones",{method,headers:{"content-type":"application/json"},...(data?{body:JSON.stringify(data)}:{})});
  const b=await r.json().catch(()=>null);if(!r.ok)throw new Error(b?.error?.message??"No se pudo completar.");return b;
}
export default function PhonesEditor(){
  const [rows,setRows]=useState<Row[]>([]),[phone,setPhone]=useState(""),[label,setLabel]=useState(""),[message,setMessage]=useState(""),[pending,setPending]=useState(false);
  const load=()=>call("GET").then(b=>setRows(b.phones)).catch(e=>setMessage(e.message));
  useEffect(()=>{void load();},[]);
  async function run(fn:()=>Promise<unknown>){setPending(true);setMessage("");try{await fn();await load();}catch(e){setMessage((e as Error).message);}finally{setPending(false);}}
  return <div className="booking-panel">
    <form onSubmit={e=>{e.preventDefault();void run(async()=>{await call("POST",{phone,label});setPhone("");setLabel("");});}}>
      <label>Teléfono con prefijo<input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+34 612 345 678" required maxLength={30}/></label>
      <label>Nombre (opcional)<input value={label} onChange={e=>setLabel(e.target.value)} maxLength={100}/></label>
      <div className="actions"><Button type="submit" disabled={pending}>Añadir teléfono</Button></div>
    </form>
    <p role="status" aria-live="polite">{message}</p>
    {rows.length===0?<p className="muted">No hay teléfonos autorizados: nadie puede reservar.</p>:
    <ul>{rows.map(r=><li key={r.phone} className="actions"><span>{r.phone}{r.label?` · ${r.label}`:""}</span>
      <Button type="button" variant="secondary" disabled={pending} onClick={()=>void run(()=>call("DELETE",{phone:r.phone}))}>Quitar</Button></li>)}</ul>}
  </div>;
}
