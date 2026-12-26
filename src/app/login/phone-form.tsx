"use client";
import { useState } from "react";
import { Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
const input="min-h-12 w-full rounded-lg bg-panel px-4 py-3 shadow-sm outline-offset-4 focus:outline-2 focus:outline-primary disabled:opacity-50";
type Step="phone"|"code"|"surname";
export default function PhoneLoginForm({returnTo}:{returnTo:string}){
  const [phone,setPhone]=useState(""),[code,setCode]=useState(""),[surname,setSurname]=useState("");
  const [step,setStep]=useState<Step>("phone"),[pending,setPending]=useState(false),[message,setMessage]=useState("");
  async function post(url:string,data:object){
    const r=await fetch(url,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)});
    return {ok:r.ok,body:await r.json().catch(()=>null)};
  }
  async function submit(e:React.FormEvent){e.preventDefault();setPending(true);setMessage("");
    try{
      if(step==="phone"){
        const r=await post("/api/phone-login/request",{phone});
        if(r.ok){setCode("");setSurname("");setStep(r.body?.step==="surname"?"surname":"code");return;}
        setMessage(r.body?.error?.message??"No se pudo entrar.");
      }else{
        const r=await post("/api/phone-login/verify",step==="code"?{phone,code}:{phone,surname});
        if(r.ok){window.location.href=returnTo;return;}
        setMessage(r.body?.error?.message??"No se pudo entrar.");
      }
    }catch{setMessage("No se pudo conectar.");}finally{setPending(false);}}
  return <div className="mt-8 flex flex-col items-center space-y-5 text-center">
    <form className="flex w-full max-w-xs flex-col items-center space-y-5" onSubmit={submit}>
      {step==="phone"&&<div className="relative w-full"><input id="phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={20} placeholder=" " pattern="\+?(?:\s*\d){9,15}\s*" title="Escribe un número de teléfono, por ejemplo 612 345 678" value={phone} onChange={e=>setPhone(e.target.value.replace(/[^\d+ ]/g,"").replace(/(?!^)\+/g,""))} disabled={pending} className={"peer border border-primary/30 "+input}/><label htmlFor="phone" className="pointer-events-none absolute left-3 top-1/2 flex -translate-y-1/2 items-center gap-2 rounded bg-panel px-1 text-muted transition-all peer-focus:top-0 peer-focus:text-xs peer-focus:font-semibold peer-focus:text-primary peer-[:not(:placeholder-shown)]:top-0 peer-[:not(:placeholder-shown)]:text-xs peer-[:not(:placeholder-shown)]:font-semibold peer-[:not(:placeholder-shown)]:text-primary"><Phone aria-hidden="true" className="size-4"/>Teléfono</label></div>}
      {step==="code"&&<div className="w-full"><label htmlFor="code" className="mb-2 block text-sm font-semibold">Código de 6 números que te hemos enviado por WhatsApp</label><input id="code" inputMode="numeric" autoComplete="one-time-code" required pattern="\d{6}" maxLength={6} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,""))} disabled={pending} className={input}/></div>}
      {step==="surname"&&<div className="w-full"><p className="mb-4 text-sm">Ahora no podemos enviarte el código.</p><label htmlFor="surname" className="mb-2 block text-sm font-semibold">Primer apellido</label><input id="surname" autoComplete="family-name" required maxLength={100} value={surname} onChange={e=>setSurname(e.target.value)} disabled={pending} className={input}/></div>}
      <Button type="submit" disabled={pending}>{pending?"Comprobando…":step==="phone"?"Solicitar Código":"Entrar"}</Button>
    </form>
    {step!=="phone"&&<button type="button" className="text-sm underline" disabled={pending} onClick={()=>{setStep("phone");setMessage("");}}>{step==="code"?"Cambiar teléfono o pedir otro código":"Volver"}</button>}
    <p aria-live="polite" className="text-sm">{message}</p>
  </div>;
}
