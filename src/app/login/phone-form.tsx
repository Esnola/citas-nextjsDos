"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
const input="min-h-12 w-full rounded-lg bg-panel px-4 py-3 shadow-sm outline-offset-4 focus:outline-2 focus:outline-primary disabled:opacity-50";
async function post(url:string,data:unknown){
  const r=await fetch(url,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)});
  const b=await r.json().catch(()=>null);return {ok:r.ok,message:b?.error?.message as string|undefined};
}
export default function PhoneLoginForm({returnTo}:{returnTo:string}){
  const [phone,setPhone]=useState(""),[sent,setSent]=useState(false),[pending,setPending]=useState(false),[message,setMessage]=useState("");
  async function ask(e:React.FormEvent){e.preventDefault();setPending(true);setMessage("");
    try{const r=await post("/api/phone-login/request",{phone});
      if(r.ok){setSent(true);setMessage("Si tu teléfono está autorizado, recibirás un código por WhatsApp.");}else setMessage(r.message??"No se pudo enviar el código.");
    }catch{setMessage("No se pudo conectar.");}finally{setPending(false);}}
  async function check(e:React.FormEvent<HTMLFormElement>){e.preventDefault();setPending(true);setMessage("");
    const code=String(new FormData(e.currentTarget).get("code")??"");
    try{const r=await post("/api/phone-login/verify",{phone,code});
      if(r.ok){window.location.href=returnTo;return;}setMessage(r.message??"Código incorrecto.");
    }catch{setMessage("No se pudo conectar.");}finally{setPending(false);}}
  return <div className="mt-8 space-y-5">
    <form className="space-y-5" onSubmit={ask}>
      <div><label htmlFor="phone" className="mb-2 block text-sm font-semibold">Teléfono (con prefijo)</label><input id="phone" type="tel" autoComplete="tel" placeholder="+34 612 345 678" required maxLength={30} value={phone} onChange={e=>setPhone(e.target.value)} disabled={pending||sent} className={input}/></div>
      {!sent&&<Button type="submit" disabled={pending}>{pending?"Enviando…":"Enviar código por WhatsApp"}</Button>}
    </form>
    {sent&&<form className="space-y-5" onSubmit={check}>
      <div><label htmlFor="code" className="mb-2 block text-sm font-semibold">Código de 6 dígitos</label><input id="code" name="code" inputMode="numeric" pattern="\d{6}" maxLength={6} required autoComplete="one-time-code" disabled={pending} className={input}/></div>
      <Button type="submit" disabled={pending}>{pending?"Comprobando…":"Entrar"}</Button>
      <Button type="button" variant="secondary" onClick={()=>{setSent(false);setMessage("");}}>Cambiar teléfono</Button>
    </form>}
    <p aria-live="polite" className="text-sm">{message}</p>
  </div>;
}
