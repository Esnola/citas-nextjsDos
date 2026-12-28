"use client";
import { CalendarCheck } from "lucide-react";
import { useCallback,useEffect,useState } from "react";
import { useToastExit } from "@/components/use-toast-exit";
import { noticeEvent } from "./changed";

type Notice={title:string;when:string};

export function ChangedToast({text}:{text?:string}){
 const [notice,setNotice]=useState<Notice|null>(null);
 useEffect(()=>{
  let timer:ReturnType<typeof setTimeout>;
  const read=()=>{
   clearTimeout(timer);
   timer=setTimeout(()=>{
    if(text){setNotice({title:"Cita cambiada",when:text});return;}
    for(const [key,title] of [["citaCreada","Cita confirmada"],["citaCambiada","Cita cambiada"]]){
     const when=sessionStorage.getItem(key);
     if(when){sessionStorage.removeItem(key);setNotice({title,when});return;}
    }
   },0);
  };
  read();
  window.addEventListener(noticeEvent,read);
  return ()=>{clearTimeout(timer);window.removeEventListener(noticeEvent,read);};
 },[text]);
 const clear=useCallback(()=>setNotice(null),[]);
 const {leaving}=useToastExit(notice,clear);
 return <div role="status" aria-live="polite" className="toast-region">
  {notice&&<p className={"toast toast-created text-lg"+(leaving?" toast-leaving":"")}><CalendarCheck size={32} aria-hidden="true"/><span><strong className="block">{notice.title}</strong>{notice.when}</span></p>}
 </div>;
}
