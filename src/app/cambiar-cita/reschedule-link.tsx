"use client";
import { useEffect,useRef,useState } from "react";
import { useRouter } from "next/navigation";
import { ChangedToast } from "@/app/mis-citas/changed-toast";
import { rememberChange } from "@/app/mis-citas/changed";
import { AppointmentCalendar,newSlotLabel,type CalendarSlot } from "@/components/appointment-calendar";
import { Button } from "@/components/ui/button";
import { NotesField } from "@/components/client-notes";
type Details={startsAt:string;endsAt:string;notes:string;patientName:string;signedIn?:boolean;clinic:{name:string;address:string;timezone:string}};
async function request(token:string,selection?:CalendarSlot,timezone?:string):Promise<Details>{
 const response=await fetch("/api/v1/appointment-change",{method:"POST",cache:"no-store",credentials:selection?"same-origin":"omit",
  headers:{"Content-Type":"application/json"},body:JSON.stringify({token,...(selection?{change:{startsAt:selection.startUtc,tz:timezone}}:{})})});
 const data=await response.json();
 if(!response.ok)throw Object.assign(new Error(data.error?.message??"No se puede abrir el enlace. Inténtalo de nuevo o contacta con la clínica."),{code:data.error?.code});
 return data;
}
async function saveNotes(token:string,notes:string){
 const response=await fetch("/api/v1/appointment-change",{method:"POST",cache:"no-store",credentials:"omit",headers:{"Content-Type":"application/json"},body:JSON.stringify({token,notes})});
 if(!response.ok)throw new Error((await response.json().catch(()=>null))?.error?.message??"No se han podido guardar las notas.");
}
export default function RescheduleLink(){
 const router=useRouter();
 const token=useRef(""),started=useRef(false);
 const [details,setDetails]=useState<Details|null>(null),[selected,setSelected]=useState<CalendarSlot|null>(null);
 const [valid,setValid]=useState(false),[pending,setPending]=useState(true),[message,setMessage]=useState(""),[done,setDone]=useState(false),[blocked,setBlocked]=useState(false),[revision,setRevision]=useState(0);
 const [draft,setDraft]=useState<string|null>(null);
 useEffect(()=>{
  if(started.current)return;started.current=true;
  // Enlaces nuevos: /c/<token>. Los ya enviados (/c#<token>) siguen valiendo y se limpian del historial.
  const fragment=window.location.hash.slice(1);
  token.current=fragment||(window.location.pathname.match(/^\/c\/([^/]+)$/)?.[1]??"");
  if(fragment)window.history.replaceState(null,"",window.location.pathname);
  if(!token.current){setMessage("Enlace no válido. Abre el enlace completo del aviso o contacta con la clínica.");setPending(false);return;}
  request(token.current).then(setDetails).catch(e=>setMessage(e.message)).finally(()=>setPending(false));
 },[]);
 const format=(iso:string)=>new Intl.DateTimeFormat("es-ES",{timeZone:details?.clinic.timezone,dateStyle:"full",timeStyle:"short",hourCycle:"h23"}).format(new Date(iso));
 const heading=<h1>{details?.patientName?`${details.patientName}, puedes cambiar tu cita`:"Puedes cambiar tu cita"}</h1>;
 if(done)return <><ChangedToast text={details?format(details.startsAt):undefined}/><div role="status"><h1>{details?.patientName?`${details.patientName}, cita cambiada`:"Cita cambiada"}</h1><p>{details?.clinic.name} · {details&&format(details.startsAt)}</p><p>El enlace anterior ya no permite más cambios.</p></div></>;
 // Un solo botón: guarda las indicaciones y, si hay horario nuevo, cambia la cita.
 const notes=draft??details?.notes??"",dirty=!!details&&notes!==details.notes,ready=selected?valid:dirty;
 return <>{heading}<section className="booking-panel" aria-busy={pending}>
  {details&&<><h2>{details.clinic.name}</h2><p>{details.clinic.address}</p><p>Cita actual: <strong>{format(details.startsAt)}</strong></p>
   {!blocked&&<form onSubmit={async e=>{
    e.preventDefault();if(!ready||pending)return;setPending(true);setMessage("");
    try{
     if(dirty){await saveNotes(token.current,notes);setDetails({...details,notes});}
     if(!selected){setMessage("Indicaciones guardadas.");return;}
     const changed=await request(token.current,selected,details.clinic.timezone);token.current="";
     if(changed.signedIn){rememberChange(changed.startsAt,changed.clinic.timezone);router.push("/mis-citas");return;}
     setDetails(changed);setDone(true);}
    catch(e){const error=e as Error&{code?:string};setMessage(error.message);
     if(error.code==="SLOT_TAKEN"||error.code==="SLOT_UNAVAILABLE"){setSelected(null);setRevision(n=>n+1);}
     if(error.code==="RESCHEDULE_LINK_INVALID"){token.current="";setBlocked(true);}
    }finally{setPending(false);}
   }}>
    <AppointmentCalendar timezone={details.clinic.timezone} initialDate={details.startsAt} ownStart={details.startsAt} value={selected} onChange={setSelected} onValidityChange={setValid} disabled={pending} refreshKey={revision} monthNote={selected&&<p className="new-slot">Nuevo horario<strong>{newSlotLabel(selected.startUtc,details.clinic.timezone)}</strong></p>}/>
    <NotesField value={notes} onChange={value=>{setDraft(value);setMessage("");}}/>
    <Button type="submit" disabled={!ready||pending}>{pending?"Guardando…":"Confirmar cambio"}</Button>
   </form>}
  </>}
  {!details&&pending&&<p role="status">Validando enlace…</p>}
  <p role="status" aria-live="polite" className="form-message">{message}</p>
 </section></>;
}
