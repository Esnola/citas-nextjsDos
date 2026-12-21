"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
const input="min-h-12 w-full rounded-lg bg-panel px-4 py-3 shadow-sm outline-offset-4 focus:outline-2 focus:outline-primary disabled:opacity-50";
export default function AdminLoginForm(){
  const [pending,setPending]=useState(false);const [message,setMessage]=useState("");
  return <form className="mt-8 space-y-5" onSubmit={async event=>{
    event.preventDefault();setPending(true);setMessage("");
    const data=new FormData(event.currentTarget);
    try{
      const r=await fetch("/api/admin-login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({user:data.get("user"),password:data.get("password")})});
      if(r.ok){window.location.href="/admin";return;}
      const b=await r.json().catch(()=>null);setMessage(b?.error?.message??"No se pudo acceder.");
    }catch{setMessage("No se pudo conectar. Inténtalo de nuevo.");}finally{setPending(false);}
  }}>
    <div><label htmlFor="user" className="mb-2 block text-sm font-semibold">Usuario</label><input id="user" name="user" autoComplete="username" required maxLength={254} disabled={pending} className={input}/></div>
    <div><label htmlFor="password" className="mb-2 block text-sm font-semibold">Contraseña</label><input id="password" name="password" type="password" autoComplete="current-password" required maxLength={200} disabled={pending} className={input}/></div>
    <Button type="submit" disabled={pending}>{pending?"Entrando…":"Entrar"}</Button><p aria-live="polite" className="text-sm">{message}</p>
  </form>;
}
