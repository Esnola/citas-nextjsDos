"use client";
import { useRef,useState,type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AppointmentCalendar,newSlotLabel,type CalendarSlot } from "@/components/appointment-calendar";
import { Button } from "@/components/ui/button";
import { NotesField } from "@/components/client-notes";
import { saveNotes } from "./save-notes";
import { rememberChange } from "../changed";

export default function Reschedule({id,startsAt,timezone,initialNotes,back,cancel}:{id:string;initialNotes:string;startsAt:string;timezone:string;back:ReactNode;cancel:ReactNode}){
 const router=useRouter(),key=useRef<string|null>(null);
 const [selected,setSelected]=useState<CalendarSlot|null>(null),[valid,setValid]=useState(false);
 const [pending,setPending]=useState(false),[message,setMessage]=useState(""),[revision,setRevision]=useState(0);
// Un solo botón: guarda las indicaciones y, si hay horario nuevo, cambia la cita.
 const [notes,setNotes]=useState(initialNotes),[saved,setSaved]=useState(initialNotes);
 const ready=selected?valid:notes!==saved;
 async function confirm(){
  if(!ready)return;
  setPending(true);setMessage("");
  try{
   if(notes!==saved){await saveNotes(id,notes);setSaved(notes);}
   if(!selected){setMessage("Indicaciones guardadas.");return;}
   key.current??=crypto.randomUUID();
   const r=await fetch(`/api/v1/appointments/${id}/reschedule`,{method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":key.current},body:JSON.stringify({startsAt:selected.startUtc,tz:timezone})});
   const v=await r.json();
   if(!r.ok){
    if(v.error?.code==="SLOT_TAKEN"){setSelected(null);setRevision(n=>n+1);key.current=null;}
    throw new Error(v.error?.message??"No se pudo cambiar la cita.");
   }
   rememberChange(selected.startUtc,timezone);
   router.push("/mis-citas");
  }catch(e){setMessage((e as Error).message);}finally{setPending(false);}
 }
 return <section className="booking-panel" aria-label="Cambiar la cita" aria-busy={pending}>
  <AppointmentCalendar hideHint timezone={timezone} initialDate={startsAt} ownStart={startsAt} value={selected} onChange={slot=>{setSelected(slot);key.current=null;}} onValidityChange={setValid} disabled={pending} refreshKey={revision} monthNote={selected&&<p className="new-slot">Nuevo horario<strong>{newSlotLabel(selected.startUtc,timezone)}</strong></p>}/>
  <NotesField value={notes} onChange={value=>{setNotes(value);setMessage("");}}/>
  <p role="status" aria-live="polite" className="form-message">{message}</p>
  <div className="detail-bar"><div>{back}</div><Button type="button" className="cursor-pointer" onClick={confirm} disabled={!ready||pending}>{pending?"Confirmando…":"Confirmar cambio"}</Button><div>{cancel}</div></div>
 </section>;
}
