"use client";
import { CircleCheck,X } from "lucide-react";
import { useCallback,useEffect,useState } from "react";
import { useToastExit } from "@/components/use-toast-exit";

// Aviso tras cancelar: el detalle deja la fecha en sessionStorage y aquí se muestra una vez.
export function CancelToast(){
 const [when,setWhen]=useState("");
 useEffect(()=>{
  const stored=sessionStorage.getItem("citaCancelada");
  if(!stored)return;
  const show=setTimeout(()=>{sessionStorage.removeItem("citaCancelada");setWhen(stored);},0);
  return ()=>clearTimeout(show);
 },[]);
 const clear=useCallback(()=>setWhen(""),[]);
 const {leaving,dismiss}=useToastExit(when,clear);
 return <div role="status" aria-live="polite" className="fixed inset-x-4 bottom-6 z-50 mx-auto max-w-md">
  {when&&<div className={(leaving?"toast-leaving ":"toast-enter ")+"flex items-start gap-3 rounded-lg bg-foreground p-4 text-background shadow-lg"}>
   <CircleCheck size={20} className="mt-0.5 shrink-0" aria-hidden="true"/>
   <p className="m-0 flex-1"><strong className="block">Cita cancelada</strong>{when}</p>
   <button type="button" aria-label="Cerrar aviso" onClick={dismiss}><X size={18} aria-hidden="true"/></button>
  </div>}
 </div>;
}
