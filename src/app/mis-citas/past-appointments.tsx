"use client";
import { History, X } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";

type PastAppointment={id:string;day:string;time:string;date:string};

export function PastAppointments({items}:{items:PastAppointment[]}){
 const ref=useRef<HTMLDialogElement>(null);
 const close=()=>ref.current?.close();
 return <>
  <Button type="button" className="cursor-pointer" aria-haspopup="dialog" onClick={()=>ref.current?.showModal()}><History size={16} aria-hidden="true"/>Citas anteriores</Button>
  <dialog ref={ref} className="modal modal-wide" aria-labelledby="past-title" onClick={e=>{if(e.target===ref.current)close();}}>
   <div className="p-5">
    <div className="flex items-center justify-between gap-4">
     <h2 id="past-title">Citas anteriores</h2>
     <button type="button" className="cursor-pointer p-2" aria-label="Cerrar" onClick={close}><X size={20} aria-hidden="true"/></button>
    </div>
    {items.length?<ul className="past-list">{items.map(a=><li key={a.id}>{a.day} - {a.time}<br/>{a.date}</li>)}</ul>:<p>No tienes citas anteriores.</p>}
   </div>
  </dialog>
 </>;
}
