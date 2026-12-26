"use client";
import { useState,useRef } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
export default function CancelButton({id,when}:{id:string;when:string}){
 const [pending,setPending]=useState(false),[error,setError]=useState("");const router=useRouter(),key=useRef<string|null>(null),ref=useRef<HTMLDialogElement>(null);
 const close=()=>{if(!pending)ref.current?.close();};
 async function cancel(){
  setPending(true);setError("");key.current??=crypto.randomUUID();
  try{
   const r=await fetch(`/api/v1/appointments/${id}/cancel`,{method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":key.current},body:"{}"});
   const v=await r.json();
   if(!r.ok)throw new Error(v.error.message);
   sessionStorage.setItem("citaCancelada",when);
   router.replace("/mis-citas");
  }catch(e){setError((e as Error).message);setPending(false);}
 }
 return <>
  <Button type="button" variant="destructive" aria-haspopup="dialog" onClick={()=>{setError("");ref.current?.showModal();}}><Trash2 size={16} aria-hidden="true"/>Cancelar cita</Button>
  <dialog ref={ref} className="modal" aria-labelledby="cancel-title" onCancel={e=>{if(pending)e.preventDefault();}} onClick={e=>{if(e.target===ref.current)close();}}>
   <div className="p-6 text-center">
    <h2 id="cancel-title">¿Quieres cancelar esta cita?</h2>
    <p>{when}</p>
    <div className="mt-5 flex flex-wrap justify-center gap-3">
     <Button type="button" variant="secondary" disabled={pending} onClick={close}>Conservar cita</Button>
     <Button type="button" variant="destructive" disabled={pending} onClick={cancel}>{pending?"Cancelando…":"Sí, cancelar cita"}</Button>
    </div>
    <p role="status" className="form-message">{error}</p>
   </div>
  </dialog>
 </>;
}
