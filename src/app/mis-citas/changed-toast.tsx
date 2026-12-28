"use client";
import { CalendarCheck } from "lucide-react";
import { useEffect,useState } from "react";

export function ChangedToast({text}:{text?:string}){
 const [when,setWhen]=useState("");
 useEffect(()=>{
  const stored=text??sessionStorage.getItem("citaCambiada");
  if(!stored)return;
  const show=setTimeout(()=>{sessionStorage.removeItem("citaCambiada");setWhen(stored);},0);
  return ()=>clearTimeout(show);
 },[text]);
 useEffect(()=>{
  if(!when)return;
  const hide=setTimeout(()=>setWhen(""),10000);
  return ()=>clearTimeout(hide);
 },[when]);
 return <div role="status" aria-live="polite" className="toast-region">
  {when&&<p className="toast toast-created text-lg"><CalendarCheck size={32} aria-hidden="true"/><span><strong className="block">Cita cambiada</strong>{when}</span></p>}
 </div>;
}
