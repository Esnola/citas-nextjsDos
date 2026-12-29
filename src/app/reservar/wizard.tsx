"use client";
import { showPhone } from "@/lib/phone";
import { useEffect,useRef,useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft,ArrowRight,CalendarCheck,Check,X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { rememberChange,rememberNew } from "@/app/mis-citas/changed";
import { AppointmentCalendar,newSlotLabel,type CalendarSlot } from "@/components/appointment-calendar";
type Profile={name:string|null;email:string;phoneE164:string|null;timezone:string};
async function request(url:string,method="GET",data?:unknown,key?:string){
 const r=await fetch(url,{method,headers:{"Content-Type":"application/json",...(key?{"Idempotency-Key":key}:{})},...(data?{body:JSON.stringify(data)}:{})});
 const v=await r.json();if(!r.ok)throw Object.assign(new Error(v.error?.message??"No se pudo completar la solicitud."),{code:v.error?.code});return v;
}
export default function BookingWizard({enabled,channels,rescheduleId,clinicTimezone="Europe/Madrid",hourReminder,onCancel}:{hourReminder?:{enabled:boolean;hours:number};enabled:boolean;channels:("email"|"whatsapp")[];rescheduleId?:string;clinicTimezone?:string;onCancel?:()=>void}){
 const router=useRouter();
 const tz=clinicTimezone;
 const [reminderChoice,setReminderChoice]=useState<boolean|undefined>(undefined);
 const [selected,setSelected]=useState<CalendarSlot|null>(null),[calendarReady,setCalendarReady]=useState(false),[calendarRevision,setCalendarRevision]=useState(0);
 const [selectionValid,setSelectionValid]=useState(false);
 const [step,setStep]=useState(1),[pending,setPending]=useState(false),[message,setMessage]=useState(""),[profile,setProfile]=useState<Profile|null>(null);
 const heading=useRef<HTMLHeadingElement>(null),attemptKey=useRef<string|null>(null);
 useEffect(()=>{queueMicrotask(()=>{
  try{const saved=sessionStorage.getItem("bookingSelection");if(saved){const v=JSON.parse(saved);if(v.tz===tz&&v.slot?.available&&typeof v.slot.startUtc==="string"&&!Number.isNaN(Date.parse(v.slot.startUtc)))setSelected(v.slot);}}
  catch{/* Storage may be unavailable; booking can continue without restoring a selection. */}
  setCalendarReady(true);
 });},[tz]);
 useEffect(()=>{if(step===2)heading.current?.focus();},[step]);
 async function next(){
  if(!selected||!selectionValid)return;
  try{sessionStorage.setItem("bookingSelection",JSON.stringify({slot:selected,tz}));}catch{}
  setPending(true);setMessage("");
  try{
   const response=await fetch("/api/v1/me/profile");
   if(response.status===401){router.push("/login?returnTo="+encodeURIComponent(rescheduleId?`/mis-citas/${rescheduleId}/reprogramar`:"/reservar"));return;}
   const v=await response.json();if(!response.ok)throw new Error("No se pudo cargar tu perfil.");
   setProfile(v);setStep(2);
  }catch(e){setMessage((e as Error).message);}finally{setPending(false);}
 }
 const cancel=onCancel&&<Button type="button" variant="secondary" disabled={pending} onClick={()=>{try{sessionStorage.removeItem("bookingSelection");}catch{}onCancel();}}><X size={16} aria-hidden="true"/>Cancelar</Button>;
 return <section className="booking-panel" aria-busy={pending}>
  {!enabled&&<div className="notice" role="status"><strong>Reservas aún no habilitadas</strong><p>Puedes consultar horarios. Antes de abrir las reservas, la clínica debe completar su configuración. No se están enviando avisos.</p></div>}
  <h2 ref={heading} tabIndex={-1}>{step===1?"1. Día y hora":"2. Revisa y confirma"}</h2>
  {step===1?<>
   {calendarReady?<AppointmentCalendar key={tz} timezone={tz} value={selected} disabled={pending} refreshKey={calendarRevision} onValidityChange={setSelectionValid} onChange={slot=>{setSelected(slot);attemptKey.current=null;}}/>:<p role="status">Preparando calendario…</p>}
   {selected&&<p className="new-slot" role="status"><CalendarCheck size={28} aria-hidden="true"/>Tu elección<strong>{newSlotLabel(selected.startUtc,tz)}</strong></p>}
   <div className="new-slot-action">{cancel}<Button onClick={next} disabled={!enabled||!selected||!selectionValid||pending}>Continuar<ArrowRight size={16} aria-hidden="true"/></Button></div>
  </>:<form className="new-confirm" onSubmit={async e=>{
   e.preventDefault();if(!selected)return;const data=new FormData(e.currentTarget);setPending(true);setMessage("");
   try{
    if(!rescheduleId)await request("/api/v1/me/profile","PATCH",{name:String(data.get("name")),phoneE164:String(data.get("phone")),timezone:tz,notificationPreferences:channels.map(channel=>({channel,enabled:true})),privacyAcknowledgement:"booking-v1"});
    attemptKey.current??=crypto.randomUUID();
    const v=await request(rescheduleId?`/api/v1/appointments/${rescheduleId}/reschedule`:"/api/v1/appointments","POST",rescheduleId?{startsAt:selected.startUtc,tz}:{startsAt:selected.startUtc,tz,notes:String(data.get("notes")??""),channels,isFirstVisit:data.has("first"),insuranceProvider:String(data.get("insurance")??""),hourReminder:reminderChoice},attemptKey.current);
    try{sessionStorage.removeItem("bookingSelection");}catch{}if(rescheduleId){rememberChange(selected.startUtc,tz);router.push("/mis-citas");}else{rememberNew(selected.startUtc,tz);onCancel?.();router.push("/mis-citas");router.refresh();}
   }catch(err){
    setMessage((err as Error).message);
    if((err as {code?:string}).code==="SLOT_TAKEN"){setSelected(null);setStep(1);setCalendarRevision(n=>n+1);attemptKey.current=null;}
   }finally{setPending(false);}
  }}>
   {selected&&<p className="new-slot"><CalendarCheck size={28} aria-hidden="true"/>Tu cita<strong>{newSlotLabel(selected.startUtc,tz)}</strong></p>}
   {!rescheduleId&&<><input name="name" aria-label="Nombre y apellidos" placeholder="Nombre y apellidos" readOnly={!!profile?.name} defaultValue={profile?.name??""} autoComplete="name" minLength={2} maxLength={255} required/>
    <label>Teléfono<input name="phone" type="tel" defaultValue={showPhone(profile?.phoneE164)} readOnly={!!profile?.phoneE164} required maxLength={30}/></label>
    <label>Notas (opcional)<textarea name="notes" rows={3} maxLength={2000}/></label>
    {hourReminder&&<label className="check"><input type="checkbox" checked={reminderChoice??hourReminder.enabled} onChange={e=>{setReminderChoice(e.target.checked);attemptKey.current=null;}}/>Recordarme la cita {hourReminder.hours} {hourReminder.hours===1?"hora":"horas"} antes</label>}
   </>}
   <p className="muted">Al confirmar se guardará la cita.</p>
   <div className="actions">{cancel}<Button type="button" variant="secondary" onClick={()=>setStep(1)}><ArrowLeft size={16} aria-hidden="true"/>Volver</Button><Button type="submit" disabled={pending||!enabled}><Check size={16} aria-hidden="true"/>{pending?"Confirmando…":rescheduleId?"Confirmar cambio":"Confirmar cita"}</Button></div>
  </form>}
  <p role="status" aria-live="polite" className="form-message">{message}</p>
 </section>;
}
