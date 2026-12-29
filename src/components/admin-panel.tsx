"use client";
import { showEmail,showPhone,toE164 } from "@/lib/phone";
import { cloneElement,isValidElement,useCallback,useEffect,useLayoutEffect,useId,useRef,useState,type FormEvent,type ReactNode,type ReactElement } from "react";
import { useToastExit } from "@/components/use-toast-exit";
import Link from "next/link";
import { Temporal } from "@js-temporal/polyfill";
import { BellOff,CalendarCheck,CalendarClock,CalendarX,X,ChevronLeft,ChevronRight,MessageCircle,MessageSquareText,NotebookPen,Phone,UserRound,CalendarDays,Save,TriangleAlert,UserX,type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppointmentStatusBadge } from "@/components/appointment-status-badge";
import { AppointmentCalendar,type CalendarSlot } from "@/components/appointment-calendar";
import { AgendaGrid } from "@/components/agenda-grid";
import { WorkingHoursEditor } from "@/components/working-hours-editor";

type Resource={id:string;name:string;active:boolean;version:number};
type Appointment={id:string;patientId:number;patientName:string;email:string;phoneE164:string;resourceId:string;resourceName:string;startsAt:string;endsAt:string;status:string;version:number;patientNotes:string|null;adminNotes:string|null;patientConfirmedAt:string|null;rescheduleRequestedAt:string|null};
type Block={id:string;resourceId:string;startsAt:string;endsAt:string;reason:string|null;everyYear?:boolean};
type Patient={id:number;name:string;email:string;phoneE164:string;timezone:string;active:boolean;version:number};
type Settings={hourReminderEnabled:boolean;version:number;clinicName:string;clinicAddress:string;timezone:string;durationMinutes:number;minNoticeMinutes:number;maxHorizonDays:number;reminderHours:number;reminderDays:number[];emailEnabled:boolean;whatsappEnabled:boolean;bookingEnabled:boolean;calendarMirrorEnabled:boolean;googleCalendarId:string};
type Agenda={timezone:string;appointments:Appointment[];blocks:Block[];hours:{resourceId:string;startsAt:string;endsAt:string}[];truncated:boolean};
type PatientChannels=Record<"email"|"whatsapp",{enabled:boolean;optedOut:boolean}>;
const patientOrderKey="citas:admin:patient-order";
const noChannels:PatientChannels={email:{enabled:false,optedOut:false},whatsapp:{enabled:false,optedOut:false}};
const emptyAgenda:Agenda={timezone:"Europe/Madrid",appointments:[],blocks:[],hours:[],truncated:false};
async function request(path:string,method="GET",body?:unknown,version?:number,signal?:AbortSignal){
 const r=await fetch("/api/v1/admin/"+path,{method,signal,headers:{"Content-Type":"application/json",...(version?{"If-Match":`"${version}"`}:{}),...(method==="POST"?{"Idempotency-Key":crypto.randomUUID()}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
 if(!r.ok){const e=await r.json().catch(()=>({}));throw new Error(`${e.error?.code??r.status}: ${e.error?.message??"No se ha guardado. Actualiza y revisa los datos."}`);}
 return r.status===204?{}:await r.json();
}
const toInstant=(value:string,timeZone:string)=>Temporal.PlainDateTime.from(value).toZonedDateTime(timeZone).toInstant().toString({smallestUnit:"millisecond"});
function Field({label,help,icon:Icon,children}:{label:string;help?:string;icon?:LucideIcon;children:ReactNode}){
 const helpId=useId();
 return <label>{Icon?<span className="note-title"><Icon aria-hidden="true" size={16}/>{label}</span>:label}{isValidElement(children)?cloneElement(children as ReactElement<{"aria-label"?:string;"aria-describedby"?:string}>,{"aria-label":label,...(help?{"aria-describedby":helpId}:{})}):children}{help&&<small id={helpId} className="block font-normal">{help}</small>}</label>;
}
/** Etiqueta con icono que hace de placeholder y sube al enfocar o tener datos. El input necesita placeholder=" " (admin.css usa :placeholder-shown). */
function FloatField({label,icon:Icon,children}:{label:string;icon:LucideIcon;children:ReactNode}){
 return <label className="float-field">{children}<span className="float-label"><Icon aria-hidden="true" size={18}/>{label}</span></label>;
}
function text(data:FormData,key:string){return String(data.get(key)??"");}
/** Desplegable con casillas. */
function MultiSelect({label,name,max,unit,initial}:{label:string;name:string;max:number;unit:[string,string];initial:number[]}){
 const [selected,setSelected]=useState(initial);
 const say=(n:number)=>`${n} ${unit[n===1?0:1]}`;
 const chosen=Array.from({length:max},(_,i)=>i+1).filter(n=>selected.includes(n));
 return <div className="multi-select"><span>{label}</span><details><summary>{chosen.map(say).join(", ")||"Ninguno"}</summary><div role="group" aria-label={label}>{Array.from({length:max},(_,i)=>i+1).map(n=><label className="check" key={n}><input type="checkbox" name={name} value={n} checked={chosen.includes(n)} onChange={e=>setSelected(list=>e.target.checked?[...list,n]:list.filter(x=>x!==n))}/>{say(n)}</label>)}</div></details></div>;
}
function NotesFields({admin="",client="",between,adminOnly=false}:{admin?:string;client?:string;between?:ReactNode;adminOnly?:boolean}){
 return <><div className="note-box note-admin"><Field label="Notas" icon={NotebookPen} help="Solo las ve la administración."><textarea name="adminNotes" rows={3} maxLength={2000} defaultValue={admin}/></Field></div>{between}{!adminOnly&&<div className="note-box note-client"><Field label="Notas Cliente" icon={MessageSquareText} help="El cliente las ve y las puede editar."><textarea name="notes" rows={3} maxLength={2000} defaultValue={client}/></Field></div>}</>;
}
const newNotes=(d:FormData)=>({...(text(d,"adminNotes").trim()?{adminNotes:text(d,"adminNotes").trim()}:{}),...(text(d,"notes").trim()?{notes:text(d,"notes").trim()}:{})});
function ManualPatientFields({initial}:{initial:Patient|null}){
 const [name,setName]=useState(initial?.name??""),[phone,setPhone]=useState(showPhone(initial?.phoneE164)),[id,setId]=useState<number|null>(initial?.id??null),[found,setFound]=useState<Patient[]>([]);
 function search(q:string){setId(null);if(q.replace(/\s/g,"").length<3){setFound([]);return;}request("patients?"+new URLSearchParams({q:q.trim(),limit:"6"})).then(r=>setFound(r.items)).catch(()=>setFound([]));}
 return <>
  <input type="hidden" name="patientId" value={id??""}/>
  <div className="patient-fields">
   <FloatField label="Nombre" icon={UserRound}><input name="name" value={name} placeholder=" " maxLength={100} autoComplete="off" required onChange={e=>{setName(e.target.value);search(e.target.value);}}/></FloatField>
   <FloatField label="Teléfono" icon={Phone}><input name="phone" type="tel" value={phone} placeholder=" " autoComplete="off" required onChange={e=>{setPhone(e.target.value);search(e.target.value);}}/></FloatField>
  </div>
  {found.length>0&&<div className="notice patient-matches">{found.map(p=><Button key={p.id} type="button" variant="secondary" onClick={()=>{setId(p.id);setName(p.name);setPhone(showPhone(p.phoneE164));setFound([]);}}>{p.name} · {showPhone(p.phoneE164)}</Button>)}</div>}
 </>;
}
// Envío a mano: abre el WhatsApp de recepción con el mensaje escrito; no pasa por Wawp.
function dayStart(day:string,zone:string){return Temporal.PlainDate.from(day).toZonedDateTime(zone).toInstant().toString({smallestUnit:"millisecond"});}
function utc(local:string,zone:string){return Temporal.PlainDateTime.from(local).toZonedDateTime(zone,{disambiguation:"reject"}).toInstant().toString({smallestUnit:"millisecond"});}
function local(iso:string,zone:string){return Temporal.Instant.from(iso).toZonedDateTimeISO(zone).toPlainDateTime().toString({smallestUnit:"minute"});}
type ToastKind="created"|"sent"|"silent"|"warning"|"inactive";
const toastIcons:Record<ToastKind,LucideIcon>={created:CalendarCheck,sent:MessageCircle,silent:BellOff,warning:TriangleAlert,inactive:UserX};
function Toast({kind,text,leaving}:{kind:ToastKind;text:string;leaving:boolean}){
 const Icon=toastIcons[kind];
 return <p className={"toast toast-"+kind+(leaving?" toast-leaving":"")}><Icon aria-hidden="true" size={22}/><span>{text}</span></p>;
}
function Modal({title,onClose,children,wide=false,medium=false}:{title:string;onClose:()=>void;children:ReactNode;wide?:boolean;medium?:boolean}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=ref.current;if(d&&!d.open)d.showModal();},[]);
 // Salida animada: el modal se puede cerrar desde muchos sitios, así que al desmontarlo se anima una copia que sube.
 useLayoutEffect(()=>{const d=ref.current;return()=>{
  if(!d)return;
  const host=d.closest(".admin-shell")??document.body,copy=d.cloneNode(true) as HTMLDialogElement,scroll=d.scrollTop;
  queueMicrotask(()=>{
   if(d.isConnected)return;
   copy.removeAttribute("open");copy.classList.add("modal-leaving");copy.inert=true;
   host.appendChild(copy);copy.showModal();copy.scrollTop=scroll;
   setTimeout(()=>copy.remove(),220);
  });
 };},[]);
 return <dialog ref={ref} className={wide?"modal modal-wide":medium?"modal modal-medium":"modal"} aria-label={title} onClose={onClose} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===ref.current)onClose();}}><div className="modal-body">{children}</div></dialog>;
}
export type AdminSection="agenda"|"patients"|"holidays"|"settings";
export function AdminPanel({section="agenda",initialDate}:{section?:AdminSection;initialDate?:string}){
 const [manualOpen,setManualOpen]=useState(false),[manualPrefill,setManualPrefill]=useState<Patient|null>(null),[resources,setResources]=useState<Resource[]>([]),[agenda,setAgenda]=useState<Agenda>(emptyAgenda),[settings,setSettings]=useState<Settings|null>(null);
 const [date,setDate]=useState(()=>Temporal.Now.plainDateISO("Europe/Madrid").toString()),[view,setView]=useState("day");
 const [message,setMessage]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false),[realtime,setRealtime]=useState(false),[selected,setSelected]=useState<Appointment|null>(null);
 const [cancelOk,setCancelOk]=useState("");
 const [rescheduleSlot,setRescheduleSlot]=useState<CalendarSlot|null>(null),[manualSlot,setManualSlot]=useState<CalendarSlot|null>(null),[calendarRevision,setCalendarRevision]=useState(0);
 const [rescheduleValid,setRescheduleValid]=useState(false),[manualValid,setManualValid]=useState(false);
 const [patients,setPatients]=useState<Patient[]>([]),[patient,setPatient]=useState<Patient|null>(null),[history,setHistory]=useState<Appointment[]>([]),[patientQ,setPatientQ]=useState(""),[patientCursor,setPatientCursor]=useState<string|null>(null),[historyCursor,setHistoryCursor]=useState<string|null>(null),[patientOpen,setPatientOpen]=useState(false),[patientPending,setPatientPending]=useState(0),[patientChannels,setPatientChannels]=useState<PatientChannels>(noChannels);
 const [patientLoading,setPatientLoading]=useState(false);
 const [notesSaved,setNotesSaved]=useState("");
 const [toast,setToast]=useState<{kind:ToastKind;text:string}|null>(null);
 const [deactivation,setDeactivation]=useState<HTMLInputElement|null>(null);
 const [confirmDelete,setConfirmDelete]=useState(false);
 const detailRef=useRef<HTMLElement>(null);
 const [dragging,setDragging]=useState<Appointment|null>(null);
 const [move,setMove]=useState<{appointment:Appointment;target:string}|null>(null);
 // Cita soltada fuera del calendario: se cancela solo si se confirma.
 const [cancelDrop,setCancelDrop]=useState<Appointment|null>(null);
 // Hueco libre pulsado en la agenda para dar una cita nueva.
 const [newSlot,setNewSlot]=useState<string|null>(null);
 // Al pulsar una tarjeta, el detalle queda a la vista aunque el horario sea largo.
 useEffect(()=>{detailRef.current?.scrollIntoView({behavior:"smooth",block:"start"});},[selected?.id]);
 const clearToast=useCallback(()=>setToast(null),[]);
 const {leaving:toastLeaving}=useToastExit(toast,clearToast);
 const [customTimezone,setCustomTimezone]=useState(false);
 const [patientOrder,setPatientOrder]=useState<number[]>([]);
 const [draggedPatient,setDraggedPatient]=useState<number|null>(null);
 const patientRequest=useRef(0);
 // Los filtros se recuerdan al recargar (solo en esta pestaña del navegador).
 const [restored,setRestored]=useState(false);
 useEffect(()=>{
  try{
   const saved=JSON.parse(sessionStorage.getItem("citas.admin.view")??"null");
   if(saved){
    if(/^\d{4}-\d{2}-\d{2}$/.test(saved.date))setDate(saved.date);
    if(saved.view==="day"||saved.view==="week")setView(saved.view);
    if(typeof saved.patientQ==="string")setPatientQ(saved.patientQ);
   }
  }catch{/* Sin almacenamiento no se recuerda. */}
  // Enlace a un día concreto (/admin?fecha=AAAA-MM-DD): manda sobre lo recordado.
  if(initialDate){setDate(initialDate);setView("day");window.history.replaceState(window.history.state,"",window.location.pathname);}
  setRestored(true);
 },[initialDate]);
 useEffect(()=>{
  if(!restored)return;
  try{sessionStorage.setItem("citas.admin.view",JSON.stringify({date,view,patientQ}));}catch{/* idem */}
 },[restored,date,view,patientQ]);
 useEffect(()=>{
  try{
   const stored:unknown=JSON.parse(localStorage.getItem(patientOrderKey)??"[]");
   if(Array.isArray(stored))setPatientOrder([...new Set(stored.filter((id):id is number=>typeof id==="number"&&Number.isSafeInteger(id)&&id>0))]);
  }catch{/* Storage may be unavailable; ordering still works for this session. */}
 },[]);
 const patientRanks=new Map(patientOrder.map((id,index)=>[id,index]));
 const orderedPatients=[...patients].sort((a,b)=>(patientRanks.get(a.id)??Infinity)-(patientRanks.get(b.id)??Infinity));
 function movePatient(sourceId:number,targetId:number){
  if(sourceId===targetId||patientLoading)return;
  const visibleIds=orderedPatients.map(p=>p.id),from=visibleIds.indexOf(sourceId),to=visibleIds.indexOf(targetId);
  if(from<0||to<0)return;
  const fullOrder=[...new Set([...patientOrder,...visibleIds])],visibleSet=new Set(visibleIds);
  visibleIds.splice(from,1);visibleIds.splice(to,0,sourceId);
  let index=0;
  // Only replace visible slots: filtered-out patients keep their positions.
  const next=fullOrder.map(id=>visibleSet.has(id)?visibleIds[index++]:id);
  setPatientOrder(next);
  try{
   localStorage.setItem(patientOrderKey,JSON.stringify(next));
  }catch{/* Storage may be unavailable; ordering still works for this session. */}
 }
 const zone=settings?.timezone??agenda.timezone;
 const range=useCallback(()=>{
  const from=Temporal.PlainDate.from(date).toZonedDateTime({timeZone:zone,plainTime:"00:00"});
  return new URLSearchParams({from:from.toInstant().toString({smallestUnit:"millisecond"}),to:from.add({days:view==="week"?7:1}).toInstant().toString({smallestUnit:"millisecond"})});
 },[date,view,zone]);
 // Citas desde hoy hasta fin del mes en curso, para los contadores (no depende de la fecha elegida).
 const [monthAppointments,setMonthAppointments]=useState<Appointment[]|null>(null);
 const monthRange=useCallback(()=>{
  const today=Temporal.Now.plainDateISO(zone),from=today.toZonedDateTime(zone).toInstant();
  const end=today.with({day:1}).add({months:1}).toZonedDateTime(zone).toInstant(),limit=from.add({hours:31*24});
  // La API admite 31 días como máximo (octubre tiene una hora más).
  const to=Temporal.Instant.compare(end,limit)>0?limit:end;
  return new URLSearchParams({from:from.toString({smallestUnit:"millisecond"}),to:to.toString({smallestUnit:"millisecond"})});
 },[zone]);
 const agendaRequest=useRef(0);
 const refresh=useCallback(async()=>{
  const sequence=++agendaRequest.current;
  const [a,r,m]=await Promise.all([request("agenda?"+range()),request("resources"),request("agenda?"+monthRange())]);
  // Al pasar días deprisa, una respuesta atrasada no pisa a la del día elegido.
  if(sequence!==agendaRequest.current)return;
  setAgenda(a);setResources(r.items);setMonthAppointments(m.appointments);
 },[range,monthRange]);
 const shiftDate=(days:number)=>{setSelected(null);setRescheduleSlot(null);setDate(current=>Temporal.PlainDate.from(current||Temporal.Now.plainDateISO("Europe/Madrid")).add({days}).toString());};
 const run=async(fn:()=>Promise<void>)=>{setBusy(true);setError("");setMessage("");try{await fn();setMessage(previous=>previous||"Guardado. La agenda está actualizada.");}catch(e){setError(e instanceof Error?e.message:"No se puede completar la operación.");}finally{setBusy(false);}};
 useEffect(()=>{let active=true;void Promise.all([request("settings"),request("resources")]).then(([s,r])=>{if(active){setSettings(s);setCustomTimezone(s.timezone!=="Europe/Madrid");setResources(r.items);}}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[]);
 useEffect(()=>{
  if(!restored)return;
  let active=true;const update=()=>{void refresh().catch(e=>{if(active)setError(e.message);});};update();
  const stream=new EventSource("/api/v1/admin/agenda/stream");
  stream.onopen=()=>{if(active)setRealtime(true);update();};
  stream.addEventListener("agenda-invalidated",update);
  stream.onerror=()=>{if(active)setRealtime(false);};
  const poll=setInterval(update,15000);window.addEventListener("focus",update);
  return()=>{active=false;stream.close();clearInterval(poll);window.removeEventListener("focus",update);};
 },[refresh,restored]);
 const loadPatients=useCallback(async(cursor?:string,signal?:AbortSignal)=>{
  const sequence=++patientRequest.current;
  setPatientLoading(true);
  try{
   const q=new URLSearchParams({q:patientQ,...(cursor?{cursor}:{})});
   const r=await request("patients?"+q,"GET",undefined,undefined,signal);
   if(sequence===patientRequest.current&&!signal?.aborted){setPatients(r.items);setPatientCursor(r.nextCursor);}
  }finally{if(sequence===patientRequest.current&&!signal?.aborted)setPatientLoading(false);}
 },[patientQ]);
 useEffect(()=>{
  if(section!=="patients")return;
  const controller=new AbortController();
  setPatientCursor(null);
  setPatientLoading(true);
  setError("");
  const timer=setTimeout(()=>{void loadPatients(undefined,controller.signal).catch(e=>{
   if(!controller.signal.aborted)setError(e instanceof Error?e.message:"No se pueden cargar los pacientes.");
  });},250);
  return()=>{clearTimeout(timer);controller.abort();patientRequest.current++;};
 },[section,loadPatients]);
 async function openPatient(id:number,cursor?:string){const r=await request(`patients/${id}`+(cursor?"?cursor="+encodeURIComponent(cursor):""));setPatient(r.profile);setPatientPending(r.pendingAppointments??0);setPatientChannels(r.channels??noChannels);setHistory(r.items);setHistoryCursor(r.nextCursor);}
 const [upcoming,setUpcoming]=useState<{patient:Patient;items:Appointment[];cursor:string|null}|null>(null);
 // Abrir un modal solo lee: sin «Guardando…» ni mensaje de «Guardado».
 const quiet=async(fn:()=>Promise<void>)=>{setError("");setMessage("");try{await fn();}catch(e){setError(e instanceof Error?e.message:"No se puede completar la operación.");}};
 async function openUpcoming(p:Patient,cursor?:string){const r=await request(`patients/${p.id}?upcoming=1`+(cursor?"&cursor="+encodeURIComponent(cursor):""));setUpcoming(previous=>({patient:p,items:cursor&&previous?[...previous.items,...r.items]:r.items,cursor:r.nextCursor}));}
 // La cita se mueve siempre; `notify` solo decide si se avisa al paciente.
 const applyMove=(notify:boolean)=>{
  if(!move)return;
  const {appointment,target}=move;setMove(null);
  void run(async()=>{
   let r;
   try{r=await request(`appointments/${appointment.id}/reschedule`,"POST",{startsAt:toInstant(target,zone),tz:zone,notify});}
   catch(e){
    if(!(e instanceof Error&&e.message.startsWith("PATIENT_INACTIVE")))throw e;
    setToast({kind:"inactive",text:`No se ha movido la cita: ${appointment.patientName} está desactivado. En Pacientes, marca «Paciente activo», guarda y vuelve a moverla.`});setMessage(" ");return;
   }
   setSelected(null);setCalendarRevision(n=>n+1);await refresh();
   setToast(!notify?{kind:"silent",text:"Cita cambiada sin enviar WhatsApp"}:r.notifications?.some((n:{kind:string})=>n.kind==="reschedule")?{kind:"sent",text:`Cita cambiada. WhatsApp en camino a ${appointment.patientName}`}:{kind:"warning",text:`Cita cambiada. ${appointment.patientName} no tiene WhatsApp activado: no se le avisa`});setMessage(" ");
  });
 };
 const applyCancel=(notify:boolean)=>{
  if(!cancelDrop)return;
  const appointment=cancelDrop;setCancelDrop(null);
  void run(async()=>{
   await request(`appointments/${appointment.id}/cancel`,"POST",{notify});
   setSelected(null);setCalendarRevision(n=>n+1);await refresh();
   setToast({kind:notify?"created":"silent",text:notify?`Cita de ${appointment.patientName} cancelada`:"Cita cancelada sin enviar WhatsApp"});setMessage(" ");
  });
 };
 // Festivos ya marcados: una línea por fecha aunque haya varios sillones.
 const [holidays,setHolidays]=useState<Block[]>([]);
 const loadHolidays=useCallback(async()=>{setHolidays((await request("time-off")).items);},[]);
 useEffect(()=>{if(section==="holidays")void loadHolidays().catch(e=>setError(e.message));},[section,loadHolidays]);
 const holidayGroups=[...holidays.reduce((groups,b)=>{const key=`${b.startsAt}|${b.endsAt}|${b.reason??""}`;return groups.set(key,[...(groups.get(key)??[]),b]);},new Map<string,Block[]>()).entries()];
 const holidayDates=(b:Block)=>{const start=local(b.startsAt,zone),end=local(b.endsAt,zone);if(!start.endsWith("00:00")||!end.endsWith("00:00"))return `${fmt(b.startsAt)} — ${fmt(b.endsAt)}`;const first=start.slice(0,10),last=Temporal.PlainDate.from(end.slice(0,10)).subtract({days:1}).toString();// Los que se repiten todos los años van sin día de la semana ni año.
  const title=b.everyYear?(d:string)=>new Intl.DateTimeFormat("es-ES",{timeZone:"UTC",day:"numeric",month:"long"}).format(new Date(d+"T12:00:00Z")):dayTitle;
  return first===last?title(first):`${title(first)} — ${title(last)}`;};
 const isRange=(b:Block)=>local(b.startsAt,zone).slice(0,10)!==local(new Date(Date.parse(b.endsAt)-1).toISOString(),zone).slice(0,10);
 const openManual=(initial:Patient|null)=>{setManualPrefill(initial);setManualSlot(null);setError("");setMessage("");setManualOpen(true);};
 const closeManual=()=>{setManualOpen(false);setError("");};
 const submit=(fn:(data:FormData)=>Promise<void>)=>(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();const data=new FormData(e.currentTarget,(e.nativeEvent as SubmitEvent).submitter);void run(()=>fn(data));};
 const savePatient=async(d:FormData)=>{await request("patients"+(patient?"/"+patient.id:""),patient?"PUT":"POST",{name:text(d,"name"),email:patient?.email??toE164(text(d,"phone")).replace(/\D/g,"")+"@telefono.local",phoneE164:text(d,"phone"),timezone:patient?.timezone??zone,active:d.has("active"),channels:!patientChannels.whatsapp.optedOut&&d.has("whatsapp")?["whatsapp"]:[]},patient?.version);await loadPatients();setPatientOpen(false);setMessage("Paciente guardado.");};
 const fmt=(iso:string)=>new Intl.DateTimeFormat("es-ES",{timeZone:zone,dateStyle:"full",timeStyle:"short",hour12:false}).format(new Date(iso));
 const dayTitle=(d:string)=>new Intl.DateTimeFormat("es-ES",{timeZone:"UTC",weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(new Date(d+"T12:00:00Z"));
 // Contadores de la barra de la agenda; las canceladas no cuentan.
 const today=Temporal.Now.plainDateISO(zone).toString(),viewEnd=Temporal.PlainDate.from(date||today).add({days:view==="week"?7:1}).toString();
 const todayCount=monthAppointments?.filter(a=>a.status!=="cancelled"&&local(a.startsAt,zone).startsWith(today)).length;
 const viewCount=agenda.appointments.filter(a=>{const day=local(a.startsAt,zone).slice(0,10);return a.status!=="cancelled"&&day>=date&&day<viewEnd;}).length;
 const futureCount=monthAppointments?.filter(a=>a.status==="confirmed"&&new Date(a.startsAt)>new Date()).length;
 return <div className="admin-workspace">
  <header><p className="eyebrow">RECEPCIÓN</p><div className="admin-title"><h1>{section==="agenda"?"Agenda":"Administración"}</h1>{section==="agenda"&&<><Button onClick={()=>openManual(null)}>Cita manual</Button><p className="muted" role="status">{realtime?"En directo · SSE conectado":"Actualización reducida · consulta cada 15 segundos"}</p></>}</div></header>
  <div role="status" aria-live="polite">{busy?"Guardando…":message}</div><p role="alert" className="form-message">{error}</p>
  <div className="toast-region" role="status" aria-live="polite">{toast&&<Toast key={toast.kind+toast.text} {...toast} leaving={toastLeaving}/>}</div>
  {section==="agenda"&&<section aria-label="Agenda">
   <div className="booking-panel"><div className="field-row agenda-toolbar"><div className="date-stepper"><Button type="button" variant="secondary" aria-label="Día anterior" title="Día anterior" onClick={()=>shiftDate(-1)}><ChevronLeft aria-hidden="true" size={20}/></Button><Field label="Fecha"><input type="date" value={date} onChange={e=>setDate(e.target.value)}/></Field><Button type="button" variant="secondary" aria-label="Día siguiente" title="Día siguiente" onClick={()=>shiftDate(1)}><ChevronRight aria-hidden="true" size={20}/></Button></div><Field label="Vista"><select value={view} onChange={e=>setView(e.target.value)}><option value="day">Día</option><option value="week">Semana desde la fecha</option></select></Field><dl className="agenda-stats"><div><dt>Hoy</dt><dd>{todayCount??"–"}</dd></div><div><dt>{view==="week"?"Semana elegida":"Día elegido"}</dt><dd>{viewCount}</dd></div><div><dt>Pendientes este mes</dt><dd>{futureCount??"–"}</dd></div></dl></div></div>
   {agenda.truncated&&<p role="alert">El rango supera el límite operativo. Filtra por día; esta vista no está completa.</p>}
   {Array.from({length:view==="week"?7:1},(_,i)=>Temporal.PlainDate.from(date).add({days:i}).toString()).map(day=>{
    const next=Temporal.PlainDate.from(day).add({days:1}).toString();
    const blocks=agenda.blocks.filter(b=>local(b.startsAt,zone)<`${next}T00:00`&&local(b.endsAt,zone)>`${day}T00:00`);
    // Festivo: un bloqueo que cubre el día entero.
    const holiday=blocks.find(b=>local(b.startsAt,zone)<=`${day}T00:00`&&local(b.endsAt,zone)>=`${next}T00:00`);
    const opening=[...new Set(agenda.hours.filter(h=>local(h.startsAt,zone).startsWith(day)).map(h=>`${local(h.startsAt,zone).slice(11)}–${local(h.endsAt,zone).slice(11)}`))].join(" · ");
    const booked=agenda.appointments.some(a=>local(a.startsAt,zone).startsWith(day));
    // En la vista semanal salen todos los días laborables y festivos, tengan citas o no.
    if(view==="week"&&!opening&&!holiday&&!booked)return null;
    return <section key={day} className="agenda-day">
    {holiday?<div className="agenda-holiday"><h3>{dayTitle(day)}</h3><strong>Festivo</strong>{holiday.reason&&<span>{holiday.reason}</span>}</div>:<><h3>{dayTitle(day)}</h3><p className="muted">{opening||"Sin horario de apertura"}</p></>}
    {(!holiday||booked)&&<AgendaGrid day={day} step={settings?.durationMinutes??30} hours={agenda.hours} appointments={agenda.appointments} blocks={agenda.blocks} local={iso=>local(iso,zone)} onSelect={a=>{setSelected(a);setCancelOk("");setNotesSaved("");setRescheduleSlot(null);setError("");setMessage("");}} dragging={dragging} onDrag={setDragging} onMove={(appointment,target)=>setMove({appointment,target})} onDropOutside={appointment=>{setError("");setMessage("");setCancelDrop(appointment);}} earliest={()=>local(new Date(Date.now()+(settings?.minNoticeMinutes??0)*60000).toISOString(),zone).replace(" ","T").slice(0,16)} onNew={target=>{setError("");setMessage("");setNewSlot(target);}} now={()=>local(new Date().toISOString(),zone).replace(" ","T").slice(0,16)}/>}
    {!booked&&!holiday&&<p>No hay citas en este día.</p>}
    {blocks.filter(b=>b!==holiday).map(b=><article key={b.id} className="notice"><strong>Bloqueo</strong><p>{fmt(b.startsAt)} — {fmt(b.endsAt)}</p><p>{b.reason}</p><Button variant="secondary" disabled={busy} onClick={()=>void run(async()=>{await request("time-off/"+b.id,"DELETE");await refresh();})}>Retirar bloqueo</Button></article>)}
   </section>;})}
   {selected&&<Modal title="Detalle de cita" onClose={()=>{setSelected(null);setRescheduleSlot(null);setError("");}} wide><section ref={detailRef} className="booking-panel"><div className="detail-head"><h2><UserRound aria-hidden="true" size={20}/>{selected.patientName}</h2><p><CalendarDays aria-hidden="true" size={18}/>{fmt(selected.startsAt)}</p><p><Phone aria-hidden="true" size={18}/>{[showEmail(selected.email),showPhone(selected.phoneE164)].filter(Boolean).join(" · ")}</p></div>{selected.status==="confirmed"&&(selected.rescheduleRequestedAt?<p role="status">Cambio solicitado por WhatsApp el {fmt(selected.rescheduleRequestedAt)}. Revisa la cita con el paciente antes de reprogramar.</p>:selected.patientConfirmedAt?<p>Asistencia confirmada por WhatsApp el {fmt(selected.patientConfirmedAt)}.</p>:null)}
    <details key={"acordeon-notas-"+selected.id} className="notes-accordion"><summary>Notas de la cita</summary><form id="notes-form" key={"notas-"+selected.id} onChange={()=>setNotesSaved("")} onSubmit={submit(async d=>{
     // Send only what was edited here, so an untouched field cannot overwrite the client's newer text.
     const adminNotes=text(d,"adminNotes").replace(/\r\n/g,"\n"),notes=text(d,"notes").replace(/\r\n/g,"\n");
     const changes={...(adminNotes!==(selected.adminNotes??"")?{adminNotes}:{}),...(notes!==(selected.patientNotes??"")?{patientNotes:notes}:{})};
     if(Object.keys(changes).length){await request(`appointments/${selected.id}`,"PATCH",changes,selected.version);setSelected({...selected,...changes});await refresh();}
     setNotesSaved(selected.id);
    })}><NotesFields admin={selected.adminNotes??""} client={selected.patientNotes??""} between={<div className="notes-save"><Button variant="secondary" disabled={busy}><Save aria-hidden="true" size={18}/>Guardar notas</Button>{notesSaved===selected.id&&<p role="status">Notas guardadas.</p>}</div>}/></form></details>
    <div className="detail-side">{selected.status==="confirmed"&&new Date(selected.startsAt)>new Date()&&<form id="cancel-appointment" onSubmit={submit(async data=>{const notify=data.has("notify");await request(`appointments/${selected.id}/cancel`,"POST",{notify});setSelected(null);await refresh();if(!notify){setToast({kind:"silent",text:"Cita cancelada sin enviar WhatsApp"});setMessage(" ");}})}><label className="check"><input name="notify" type="checkbox" defaultChecked/>Enviar WhatsApp de cancelación</label><label className="check"><input type="checkbox" required checked={cancelOk===selected.id} onChange={e=>setCancelOk(e.target.checked?selected.id:"")}/>Confirmo cancelación</label></form>}
      <div className="detail-footer">{selected.status==="confirmed"&&new Date(selected.startsAt)>new Date()&&<Button form="cancel-appointment" variant="secondary" className="danger" disabled={busy||cancelOk!==selected.id}><CalendarX aria-hidden="true" size={18}/>Cancelar cita</Button>}<Button type="button" variant="secondary" onClick={()=>{setSelected(null);setRescheduleSlot(null);setError("");}}><X aria-hidden="true" size={18}/>Cerrar</Button></div></div>
    {selected.status==="confirmed"&&new Date(selected.startsAt)<=new Date()&&<p role="status">Esta cita ya ha pasado: no se puede cambiar ni cancelar.</p>}
    {selected.status==="confirmed"&&new Date(selected.startsAt)>new Date()&&<form onSubmit={submit(async()=>{
     if(!rescheduleSlot||!rescheduleValid)throw new Error("Elige un día y una hora disponibles.");
     try{await request(`appointments/${selected.id}/reschedule`,"POST",{startsAt:rescheduleSlot.startUtc,tz:zone});setSelected(null);setRescheduleSlot(null);setCalendarRevision(n=>n+1);await refresh();}
     catch(e){setRescheduleSlot(null);setCalendarRevision(n=>n+1);throw e;}
    })}>
     <AppointmentCalendar key={selected.id+":"+zone} timezone={zone} value={rescheduleSlot} onChange={setRescheduleSlot} onValidityChange={setRescheduleValid} disabled={busy} refreshKey={calendarRevision} action={<>
     {rescheduleSlot&&<p className="selection" role="status"><CalendarCheck aria-hidden="true" size={22}/><span>Nuevo horario: <strong>{rescheduleSlot.labelLocal}</strong></span></p>}
     <Button className="info" disabled={busy||!rescheduleSlot||!rescheduleValid}><CalendarClock aria-hidden="true" size={18}/>Reprogramar cita</Button></>}/></form>}
    {error&&<p role="alert" className="form-message">{error}</p>}
   </section></Modal>}
  </section>}
  {manualOpen&&<Modal title="Cita manual" onClose={closeManual} wide>
   <form className="booking-panel" onSubmit={submit(async d=>{
    if(!manualSlot||!manualValid)throw new Error("Elige un día y una hora disponibles.");
    const channels=["whatsapp"];const phoneFull=toE164(text(d,"phone")),notify=d.get("notify")!=="no";
    try{const r=await request("appointments","POST",{...(text(d,"patientId")?{patientId:Number(text(d,"patientId"))}:{patient:{name:text(d,"name"),email:phoneFull.slice(1)+"@telefono.local",phoneE164:phoneFull,timezone:zone}}),startsAt:manualSlot.startUtc,tz:zone,channels,force:false,authorizationSource:"Alta en administración",notify,...newNotes(d)});setSelected(null);setManualSlot(null);setManualOpen(false);setCalendarRevision(n=>n+1);await refresh();setToast(!notify?{kind:"silent",text:`Cita registrada para ${text(d,"name")} sin enviar WhatsApp`}:r.notifications?.some((n:{kind:string})=>n.kind==="confirmation")?{kind:"sent",text:`Cita registrada para ${text(d,"name")}. WhatsApp en camino`}:{kind:"warning",text:`Cita registrada para ${text(d,"name")}, pero no se le envía WhatsApp`});setMessage(" ");}
    catch(e){setManualSlot(null);setCalendarRevision(n=>n+1);throw e;}
   })}>
    <h2>Crear cita manual</h2>
    <ManualPatientFields key={manualPrefill?.id??"x"} initial={manualPrefill}/>
    <NotesFields adminOnly/>
    <AppointmentCalendar key={zone} timezone={zone} value={manualSlot} onChange={setManualSlot} onValidityChange={setManualValid} disabled={busy} refreshKey={calendarRevision}/>
    {manualSlot&&<p className="selection" role="status"><CalendarCheck aria-hidden="true" size={22}/><span>Horario elegido: <strong>{manualSlot.labelLocal}</strong></span></p>}
    {error&&<p role="alert" className="form-message">{error}</p>}
    <div className="actions"><Button disabled={busy||!manualSlot||!manualValid}><MessageCircle aria-hidden="true" size={18}/>Cita y WhatsApp</Button><Button name="notify" value="no" variant="secondary" className="info" disabled={busy||!manualSlot||!manualValid}><CalendarCheck aria-hidden="true" size={18}/>Solo cita</Button><Button type="button" variant="secondary" onClick={closeManual}><X aria-hidden="true" size={18}/>Cancelar</Button></div>
   </form>
  </Modal>}
  {newSlot&&<Modal title="Nueva cita" onClose={()=>{setNewSlot(null);setError("");}} medium>
   <form key={newSlot} className="booking-panel" onSubmit={submit(async d=>{
    const phoneFull=toE164(text(d,"phone")),notify=d.get("notify")!=="no";
    let r;
    // force: desde recepción se admite un hueco cercano aunque no cumpla la antelación mínima de las reservas.
    try{r=await request("appointments","POST",{...(text(d,"patientId")?{patientId:Number(text(d,"patientId"))}:{patient:{name:text(d,"name"),email:phoneFull.slice(1)+"@telefono.local",phoneE164:phoneFull,timezone:zone}}),startsAt:toInstant(newSlot,zone),tz:zone,channels:["whatsapp"],force:true,authorizationSource:"Alta en administración",notify,...newNotes(d)});}
    catch(e){
     if(e instanceof Error&&e.message.startsWith("PATIENT_INACTIVE"))throw new Error(`${text(d,"name")} está desactivado. En Pacientes, marca «Paciente activo», guarda y vuelve a darle la cita.`);
     throw e;
    }
    setNewSlot(null);setSelected(null);setCalendarRevision(n=>n+1);await refresh();
    setToast(!notify?{kind:"silent",text:`Cita registrada para ${text(d,"name")} sin enviar WhatsApp`}:r.notifications?.some((n:{kind:string})=>n.kind==="confirmation")?{kind:"sent",text:`Cita registrada para ${text(d,"name")}. WhatsApp en camino`}:{kind:"warning",text:`Cita registrada para ${text(d,"name")}, pero no se le envía WhatsApp`});setMessage(" ");
   })}><h2>Nueva cita</h2><p className="selection"><CalendarCheck aria-hidden="true" size={22}/><span>Horario elegido: <strong>{fmt(toInstant(newSlot,zone))}</strong></span></p>
    <ManualPatientFields initial={null}/>
    <NotesFields adminOnly/>
    {error&&<p role="alert" className="form-message">{error}</p>}
    <div className="actions"><Button disabled={busy}><MessageCircle aria-hidden="true" size={18}/>Cita y WhatsApp</Button><Button name="notify" value="no" variant="secondary" className="info" disabled={busy}><CalendarCheck aria-hidden="true" size={18}/>Solo cita</Button><Button type="button" variant="secondary" onClick={()=>{setNewSlot(null);setError("");}}><X aria-hidden="true" size={18}/>Cancelar</Button></div>
   </form>
  </Modal>}
  {move&&<Modal title="Cambio de cita" onClose={()=>applyMove(false)}>
   <div className="booking-panel"><h2>¿Enviar WhatsApp a {move.appointment.patientName}?</h2>
    <p>La cita pasa de {fmt(move.appointment.startsAt)} a {fmt(toInstant(move.target,zone))}.</p>
    <div className="actions"><Button type="button" disabled={busy} onClick={()=>applyMove(true)}>Enviar WhatsApp</Button><Button type="button" variant="secondary" autoFocus disabled={busy} onClick={()=>applyMove(false)}>No enviar</Button></div>
   </div>
  </Modal>}
  {cancelDrop&&<Modal title="Cancelar cita" onClose={()=>setCancelDrop(null)} medium>
   <div className="booking-panel"><h2>¿Cancelar la cita de {cancelDrop.patientName}?</h2>
    <p>{fmt(cancelDrop.startsAt)}</p>
    <div className="actions"><Button type="button" className="danger" disabled={busy} onClick={()=>applyCancel(true)}>Cancelar y enviar WhatsApp</Button><Button type="button" variant="secondary" className="danger" disabled={busy} onClick={()=>applyCancel(false)}>Cancelar sin WhatsApp</Button><Button type="button" variant="secondary" autoFocus onClick={()=>setCancelDrop(null)}>Mantener cita</Button></div>
   </div>
  </Modal>}
  {section==="holidays"&&<section className="booking-panel"><h2>Añadir no laboral</h2><form onSubmit={submit(async d=>{const everyYear=d.has("everyYear"),created=await request("time-off","POST",{resourceIds:resources.map(r=>r.id),startsAt:dayStart(text(d,"startsAt"),zone),endsAt:dayStart(Temporal.PlainDate.from(text(d,"endsAt")||text(d,"startsAt")).add({days:1}).toString(),zone),reason:text(d,"reason")});try{if(everyYear)await request("time-off/"+created.items[0],"PUT",{everyYear});}finally{await Promise.all([refresh(),loadHolidays()]);}})}>
    <div className="field-row holiday-dates"><Field label="Inicio"><input name="startsAt" type="date" required/></Field><Field label="Fin (opcional)"><input name="endsAt" type="date"/></Field><label className="check"><input type="checkbox" name="everyYear"/>Todos los años</label></div><Field label="Motivo interno"><input name="reason" maxLength={500}/></Field><Button disabled={busy}>Guardar</Button>
   </form></section>}
  {section==="holidays"&&<section className="booking-panel"><h2>No laborales marcados</h2>
   {!holidayGroups.length&&<p className="muted">No hay no laborales próximos.</p>}
      <div className="holiday-grid">{holidayGroups.map(([key,blocks])=><article key={key} className={isRange(blocks[0])?"notice range":"notice"}><strong>{holidayDates(blocks[0])}</strong>{blocks[0].reason&&<p>{blocks[0].reason}</p>}<label className="check"><input type="checkbox" checked={blocks.some(b=>b.everyYear)} disabled={busy} onChange={e=>{const everyYear=e.target.checked;void run(async()=>{await request("time-off/"+blocks[0].id,"PUT",{everyYear});await Promise.all([refresh(),loadHolidays()]);});}}/>Todos los años</label><Button variant="secondary" disabled={busy} onClick={()=>void run(async()=>{for(const b of blocks)await request("time-off/"+b.id,"DELETE");await Promise.all([refresh(),loadHolidays()]);})}>Quitar</Button></article>)}</div>
  </section>}
  {section==="patients"&&<section><h2>Pacientes</h2><div className="booking-panel patient-toolbar">
   <div className="patient-search"><label htmlFor="patient-search">Buscar paciente</label><div className="patient-search-input"><input id="patient-search" value={patientQ} onChange={e=>setPatientQ(e.target.value)} placeholder="Nombre, correo o teléfono" maxLength={100}/>{patientQ&&<button type="button" aria-label="Limpiar filtro de pacientes" onClick={()=>setPatientQ("")}>×</button>}</div></div>
   <Button variant="secondary" onClick={()=>{setPatient(null);setPatientChannels(noChannels);setHistory([]);setHistoryCursor(null);setError("");setPatientOpen(true);}}>Nuevo paciente</Button>
   </div><p className="muted" role="status" aria-live="polite">{patientLoading?"Filtrando pacientes…":""}</p>
   <ul className="patient-list" aria-busy={patientLoading}>{orderedPatients.map(p=><li key={p.id} draggable={!patientLoading} className={draggedPatient===p.id?"patient-dragging":undefined}
    onDragStart={e=>{setDraggedPatient(p.id);e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",String(p.id));}}
    onDragEnd={()=>setDraggedPatient(null)}
    onDragOver={e=>{if(draggedPatient!==null&&!patientLoading){e.preventDefault();e.dataTransfer.dropEffect="move";}}}
    onDrop={e=>{e.preventDefault();if(draggedPatient!==null)movePatient(draggedPatient,p.id);setDraggedPatient(null);}}>
    <strong>{p.name}</strong><p>{showPhone(p.phoneE164)} · {p.active?"activo":"inactivo"}</p>
    <div className="patient-card-actions"><Button variant="secondary" aria-label={`Editar paciente ${p.name}`} onClick={()=>void quiet(async()=>{await openPatient(p.id);setPatientOpen(true);})}>Editar</Button><Button variant="secondary" aria-label={`Nueva cita para ${p.name}`} onClick={()=>openManual(p)}>Nueva cita</Button><Button variant="secondary" aria-haspopup="dialog" aria-label={`Ver citas de ${p.name}`} onClick={()=>void quiet(()=>openUpcoming(p))}>Ver citas</Button></div>
   </li>)}</ul>{!patientLoading&&!patients.length&&<p>No se han encontrado pacientes.</p>}{patientCursor&&<Button disabled={busy||patientLoading} onClick={()=>void run(()=>loadPatients(patientCursor))}>Siguiente página de pacientes</Button>}
   {upcoming&&<Modal title={`Citas de ${upcoming.patient.name}`} onClose={()=>setUpcoming(null)}>
    <div className="booking-panel"><h2>Citas de {upcoming.patient.name}</h2>
     {upcoming.items.length?<ul className="upcoming-list">{upcoming.items.map(a=><li key={a.id}><Link href={`/admin?fecha=${local(a.startsAt,zone).slice(0,10)}`}><CalendarCheck aria-hidden="true" size={20}/><span>{fmt(a.startsAt)}</span><ChevronRight aria-hidden="true" size={18}/></Link></li>)}</ul>:<p className="upcoming-empty">No tiene citas futuras.</p>}
     <div className="actions">{upcoming.cursor&&<Button type="button" variant="secondary" disabled={busy} onClick={()=>void quiet(()=>openUpcoming(upcoming.patient,upcoming.cursor!))}>Ver más</Button>}<Button type="button" variant="secondary" onClick={()=>setUpcoming(null)}>Cerrar</Button></div>
    </div>
   </Modal>}
   {patientOpen&&<Modal title={patient?"Editar paciente":"Alta de paciente"} onClose={()=>{setPatientOpen(false);setError("");}}>
    <form key={patient?.id??"new"} className="booking-panel" onSubmit={submit(savePatient)}><h2>{patient?"Editar paciente":"Alta de paciente"}</h2><Field label="Nombre"><input name="name" defaultValue={patient?.name??""} required maxLength={100} autoFocus/></Field><Field label="Teléfono"><input name="phone" type="tel" defaultValue={showPhone(patient?.phoneE164)} required/></Field><label className="check"><input name="active" type="checkbox" defaultChecked={patient?.active??true} onChange={e=>{if(patient?.active&&!e.target.checked){e.target.checked=true;setDeactivation(e.target);}}}/>Paciente activo (desactivar revoca sus sesiones, no cancela sus citas)</label><label className="check"><input name="whatsapp" type="checkbox" defaultChecked={patient?patientChannels.whatsapp.enabled&&!patientChannels.whatsapp.optedOut:true} disabled={patientChannels.whatsapp.optedOut}/>Recibe mensajes por WhatsApp{patientChannels.whatsapp.optedOut?" (el paciente se dio de baja y no se puede reactivar)":""}</label>
     {error&&<p role="alert" className="form-message">{error}</p>}
     <div className="actions"><Button disabled={busy}>{busy?"Guardando…":"Guardar paciente"}</Button><Button type="button" variant="secondary" onClick={()=>{setPatientOpen(false);setError("");}}>Cancelar</Button>{patient&&<Button type="button" variant="secondary" className="danger" disabled={busy||patientPending>0} title={patientPending>0?"Tiene citas pendientes":undefined} onClick={()=>setConfirmDelete(true)}>Eliminar paciente</Button>}</div>
     {patient&&patientPending>0&&<p className="muted">No se puede eliminar: tiene {patientPending} {patientPending===1?"cita pendiente":"citas pendientes"}. Cancélalas antes.</p>}
     {patient&&<section><h3>Historial de {patient.name}</h3>{history.map(a=><p key={a.id}>{fmt(a.startsAt)} · <AppointmentStatusBadge status={a.status}/></p>)}{!history.length&&<p>Sin citas registradas.</p>}{historyCursor&&<Button type="button" variant="secondary" onClick={()=>void run(()=>openPatient(patient.id,historyCursor))}>Siguiente página de historial</Button>}</section>}
    </form>
   </Modal>}
   {patientOpen&&patient&&confirmDelete&&<Modal title="Eliminar paciente" onClose={()=>setConfirmDelete(false)}>
    <div className="booking-panel"><h2>¿Eliminar a {patient.name}?</h2><p>Se borran sus datos personales y no se puede deshacer.</p>
     <div className="actions"><Button type="button" className="danger" disabled={busy} onClick={()=>{setConfirmDelete(false);void run(async()=>{await request(`patients/${patient.id}`,"DELETE",undefined,patient.version);await loadPatients();setPatientOpen(false);setPatient(null);setMessage("Paciente eliminado.");});}}>Eliminar</Button><Button type="button" variant="secondary" autoFocus onClick={()=>setConfirmDelete(false)}>Cancelar</Button></div>
    </div>
   </Modal>}
   {patientOpen&&patient&&deactivation&&<Modal title="Desactivar paciente" onClose={()=>setDeactivation(null)}>
    <div className="booking-panel"><h2>¿Desactivar a {patient.name}?</h2><p>Al guardar se cerrarán sus sesiones. Sus citas no se cancelan.</p>
     <div className="actions"><Button type="button" className="danger" onClick={()=>{deactivation.checked=false;setDeactivation(null);}}>Desactivar</Button><Button type="button" variant="secondary" autoFocus onClick={()=>setDeactivation(null)}>Cancelar</Button></div>
    </div>
   </Modal>}
  </section>}
  {section==="settings"&&settings&&<section className="booking-panel"><h2>Configuración de la clínica</h2><form onSubmit={submit(async d=>{
   const payload={...settings,clinicName:text(d,"clinicName"),clinicAddress:text(d,"clinicAddress"),customTimezone,timezone:customTimezone?text(d,"timezone"):"Europe/Madrid",durationMinutes:Number(text(d,"duration")),minNoticeMinutes:Math.round(Number(text(d,"notice"))*60),maxHorizonDays:Number(text(d,"horizon")),reminderHours:Number(text(d,"reminderHours")),reminderDays:d.getAll("reminderDays").map(Number),emailEnabled:d.has("emailEnabled"),whatsappEnabled:d.has("whatsappEnabled"),bookingEnabled:d.has("bookingEnabled"),hourReminderEnabled:d.has("hourReminderEnabled")};
   const {version,...input}=payload;const out=await request("settings","PUT",{...input,calendarMirrorEnabled:false,googleCalendarId:settings.googleCalendarId},version);setSettings(await request("settings"));await refresh();setMessage(`Configuración guardada. ${out.affectedAppointments} citas futuras conservadas. ${out.warnings.join(" ")}`);
  })}>
   <div className="settings-fields">
    <Field label="Nombre de clínica"><input name="clinicName" defaultValue={settings.clinicName} maxLength={100}/></Field>
    <Field label="Dirección"><input name="clinicAddress" defaultValue={settings.clinicAddress} maxLength={500}/></Field>
    <div className="timezone-control">
        {/*
     <button type="button" role="switch" aria-checked={customTimezone} aria-controls={customTimezone?"clinic-custom-timezone":undefined} className="timezone-switch" onClick={()=>setCustomTimezone(value=>!value)}>
      <span className="timezone-switch-track" aria-hidden="true"><span className="timezone-switch-thumb"/></span>
      <span>Personalizar zona horaria (por defecto Europe/Madrid)</span>
     </button>
     {customTimezone&&<input id="clinic-custom-timezone" name="timezone" aria-label="Zona horaria personalizada" defaultValue={settings.timezone||"Europe/Madrid"} required/>}
        */}
    </div>
    <Field label="Duración global (minutos)" help="Minutos que ocupa cada nueva cita. Implica la cantidad de citas por cada hora. Las citas ya guardadas conservan su duración."><input name="duration" type="number" min="5" max="480" defaultValue={settings.durationMinutes} required/></Field>
    <Field label="Antelación mínima (horas)" help="Tiempo mínimo desde ahora hasta el inicio al reservar o reprogramar. El admin puede forzar la creación."><input name="notice" type="number" min="0" step="any" defaultValue={Math.round(settings.minNoticeMinutes/60*100)/100} required/></Field>
    <Field label="Horizonte (días)" help="Máximo de días desde ahora para reservar o reprogramar."><input name="horizon" type="number" min="1" max="365" defaultValue={settings.maxHorizonDays} required/></Field>
    <Field label="Último recordatorio (horas antes de la cita)"><input name="reminderHours" type="number" min="1" max="8" step="1" defaultValue={settings.reminderHours} required/></Field>
    <MultiSelect label="Recordatorios: días antes" name="reminderDays" max={7} unit={["día","días"]} initial={settings.reminderDays}/>
   </div>
   <p className="muted">Los recordatorios por días se envían siempre. El de horas solo si está activado abajo; lo que marque el paciente al reservar manda sobre este ajuste. Los cambios se aplican a nuevos avisos; las citas ya creadas conservan su programación.</p>
   <div className="settings-fields">{(["hourReminderEnabled","whatsappEnabled","bookingEnabled"] as const).map((k,i)=><label className="check" key={k}><input name={k} type="checkbox" defaultChecked={settings[k]} />{["Enviar el recordatorio horas antes de la cita","Canal WhatsApp disponible","Permitir Citas Online a Clientes"][i]}</label>)}</div>
   
   <div className="actions"><Button disabled={busy}>Guardar configuración</Button></div>
  </form><WorkingHoursEditor onSaved={()=>{setCalendarRevision(n=>n+1);void refresh().catch(e=>setError(e.message));}}/></section>}
 </div>;
}
