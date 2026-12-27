"use client";
import { CalendarPlus,X } from "lucide-react";
import { useEffect,useRef,useState,type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import BookingWizard from "@/app/reservar/wizard";

// Botón «Pedir nueva cita»: el calendario se abre en una ventana.
export function NewAppointment({defaultOpen=false,...wizard}:ComponentProps<typeof BookingWizard>&{defaultOpen?:boolean}){
 const ref=useRef<HTMLDialogElement>(null);
 const [open,setOpen]=useState(defaultOpen);
 useEffect(()=>{if(open&&!ref.current?.open)ref.current?.showModal();},[open]);
 return <>
  <Button type="button" className="cursor-pointer" aria-haspopup="dialog" onClick={()=>setOpen(true)}><CalendarPlus size={16} aria-hidden="true"/>Pedir nueva cita</Button>
  <dialog ref={ref} className="modal modal-wide" aria-labelledby="new-title" onClose={()=>setOpen(false)}>
   <div className="new-appointment-head">
    <h2 id="new-title">Pedir nueva cita</h2>
    <button type="button" className="cursor-pointer p-2" aria-label="Cerrar" onClick={()=>ref.current?.close()}><X size={20} aria-hidden="true"/></button>
   </div>
   {open&&<BookingWizard {...wizard} onCancel={()=>ref.current?.close()}/>}
  </dialog>
 </>;
}
