"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
const input="min-h-12 w-full rounded-lg bg-panel px-4 py-3 shadow-sm outline-offset-4 focus:outline-2 focus:outline-primary disabled:opacity-50";
export default function PhoneLoginForm({returnTo}:{returnTo:string}){
  const [phone,setPhone]=useState(""),[pending,setPending]=useState(false),[message,setMessage]=useState("");
  async function enter(e:React.FormEvent){e.preventDefault();setPending(true);setMessage("");
    try{const r=await fetch("/api/phone-login/request",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({phone})});
      const b=await r.json().catch(()=>null);
      if(r.ok){window.location.href=returnTo;return;}setMessage(b?.error?.message??"No se pudo entrar.");
    }catch{setMessage("No se pudo conectar.");}finally{setPending(false);}}
  return <div className="mt-8 space-y-5">
    <form className="space-y-5" onSubmit={enter}>
      <div><label htmlFor="phone" className="mb-2 block text-sm font-semibold">Teléfono</label><input id="phone" type="tel" autoComplete="tel" required maxLength={30} value={phone} onChange={e=>setPhone(e.target.value)} disabled={pending} className={input}/></div>
      <Button type="submit" disabled={pending}>{pending?"Comprobando…":"Entrar"}</Button>
    </form>
    <p aria-live="polite" className="text-sm">{message}</p>
  </div>;
}
