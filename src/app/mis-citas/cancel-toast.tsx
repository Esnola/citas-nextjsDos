"use client";
import { CircleCheck,X } from "lucide-react";
import { useEffect,useState } from "react";

// Aviso tras cancelar: el detalle deja la fecha en sessionStorage y aquí se muestra una vez.
export function CancelToast(){
 const [when,setWhen]=useState("");
 useEffect(()=>{
  const stored=sessionStorage.getItem("citaCancelada");
  if(!stored)return;
  const show=setTimeout(()=>{sessionStorage.removeItem("citaCancelada");setWhen(stored);},0);
  return ()=>clearTimeout(show);
 },[]);
 useEffect(()=>{
  if(!when)return;
  const hide=setTimeout(()=>setWhen(""),8000);
  return ()=>clearTimeout(hide);
 },[when]);
 return <div role="status" aria-live="polite" className="fixed inset-x-4 bottom-6 z-50 mx-auto max-w-md">
  {when&&<div className="flex items-start gap-3 rounded-lg bg-foreground p-4 text-background shadow-lg">
   <CircleCheck size={20} className="mt-0.5 shrink-0" aria-hidden="true"/>
   <p className="m-0 flex-1"><strong className="block">Cita cancelada</strong>{when}</p>
   <button type="button" aria-label="Cerrar aviso" onClick={()=>setWhen("")}><X size={18} aria-hidden="true"/></button>
  </div>}
 </div>;
}
