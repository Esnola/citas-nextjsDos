import { CalendarClock, CheckCheck, MessageSquareText, NotebookPen } from "lucide-react";
import { AppointmentStatusBadge } from "@/components/appointment-status-badge";
import { useCardDrag } from "@/components/use-card-drag";

type Range={resourceId:string;startsAt:string;endsAt:string};
type Entry=Range&{id:string;patientName:string;status:string;adminNotes?:string|null;patientNotes?:string|null;patientConfirmedAt:string|null;rescheduleRequestedAt:string|null};

const minutes=(value:string)=>Number(value.slice(11,13))*60+Number(value.slice(14,16));
const clock=(total:number)=>`${String(Math.floor(total/60)).padStart(2,"0")}:${String(total%60).padStart(2,"0")}`;

/** Horario de un día: horas en filas y cada cita como tarjeta en su hueco (la clínica es una sola agenda). */
function CardIcon({label,className,icon:Icon}:{label:string;className:string;icon:typeof NotebookPen}){
 return <span role="img" aria-label={label} title={label} className={"inline-flex shrink-0 "+className}><Icon aria-hidden="true" size={17}/></span>;
}

export function AgendaGrid<T extends Entry>({day,step,hours,appointments,blocks,local,onSelect,dragging,onDrag,onMove,onDropOutside,earliest,onNew,now}:{
 day:string;step:number;hours:Range[];appointments:T[];blocks:Range[]; local:(iso:string)=>string;onSelect:(appointment:T)=>void;
 /** Cita que se está arrastrando (puede venir de otro día). */
 dragging:T|null;onDrag:(appointment:T|null)=>void;onMove:(appointment:T,target:string)=>void;
 /** Cita soltada donde no hay horarios. */
 onDropOutside:(appointment:T)=>void;
 /** Primer momento admitido, en hora local de la clínica (AAAA-MM-DDTHH:MM). */
 earliest:()=>string;
 /** Pulsar un hueco libre futuro (AAAA-MM-DDTHH:MM) y la hora actual, ambos en hora local de la clínica. */
 onNew:(target:string)=>void;now:()=>string;
}){
 const drag=useCardDrag<T>({onStart:onDrag,onDrop:onMove,onDropOutside,onEnd:()=>onDrag(null)});
 const onDay=(r:{startsAt:string})=>local(r.startsAt).startsWith(day);
 const open=hours.filter(onDay).map(h=>({resourceId:h.resourceId,from:minutes(local(h.startsAt)),to:local(h.endsAt).startsWith(day)?minutes(local(h.endsAt)):1440}));
 const ofDay=appointments.filter(onDay).map(a=>({...a,from:minutes(local(a.startsAt)),to:local(a.endsAt).startsWith(day)?minutes(local(a.endsAt)):1440}));
 // Las canceladas no ocupan hueco: se listan debajo del horario del día.
 const booked=ofDay.filter(a=>a.status!=="cancelled"),cancelled=ofDay.filter(a=>a.status==="cancelled");
 const starts=new Set<number>();
 for(const h of open)for(let t=h.from;t+step<=h.to;t+=step)starts.add(t);
 // Citas fuera del horario actual (p. ej. si el horario cambió) reciben su propia fila.
 for(const a of booked)if(![...starts].some(t=>t<=a.from&&a.from<t+step))starts.add(a.from);
 const rows=[...starts].sort((a,b)=>a-b);
 if(!rows.length&&!cancelled.length)return null;
 // Cuatro bloques consecutivos; el CSS los coloca en 4, 2 o 1 columnas según la pantalla.
 const size=Math.ceil(rows.length/4)||1;
 const groups=Array.from({length:Math.ceil(rows.length/size)},(_,i)=>rows.slice(i*size,(i+1)*size));
 const current=now();
 // Las citas que ya han empezado no se arrastran.
 const movable=(a:{status:string;startsAt:string})=>a.status==="confirmed"&&local(a.startsAt).replace(" ","T").slice(0,16)>current;
 // Hueco libre para la cita arrastrada: dentro del horario, sin otra cita ni bloqueo y con antelación suficiente.
 const limit=dragging?earliest():"";
 const fits=(start:number)=>{
  if(!dragging)return false;
  const end=start+step,at=`${day}T${clock(start)}`;
  return at!==local(dragging.startsAt).slice(0,16)&&at>=limit
   &&open.some(h=>h.from<=start&&end<=h.to)
   &&!booked.some(a=>a.id!==dragging.id&&a.from<end&&a.to>start)
   &&!blocks.some(b=>local(b.startsAt)<`${day}T${clock(end)}`&&local(b.endsAt)>at);
 };
 return <><div className="agenda-blocks">
  {groups.map((group,g)=><div key={group[0]} className="agenda-grid">
  {group.map((start,index)=>{
   const next=rows[g*size+index+1]??1440,end=Math.min(start+step,next);
   const cards=booked.filter(a=>a.from>=start&&a.from<next);
   const busy=booked.some(a=>a.from<end&&a.to>start);
   const blocked=blocks.some(b=>local(b.startsAt)<`${day}T${clock(end)}`&&local(b.endsAt)>`${day}T${clock(start)}`);
   const inHours=open.some(h=>h.from<=start&&start+step<=h.to);
   return <div key={start} className={index&&start>group[index-1]+step?"agenda-row agenda-row-gap":"agenda-row"}>
    <time className="agenda-time">{clock(start)}</time>
    <div className="agenda-cell" data-drop={fits(start)?`${day}T${clock(start)}`:undefined}>
     {cards.map(a=><button key={a.id} type="button" className="agenda-card" data-status={a.status} title={`${clock(a.from)}–${clock(a.to%1440)}`} aria-label={`Gestionar cita de ${a.patientName}, ${clock(a.from)}`} data-movable={movable(a)||undefined}
      onPointerDown={movable(a)?drag.start(appointments.find(x=>x.id===a.id)!,`${clock(a.from)} ${a.patientName}`):undefined}
      onClick={()=>{if(!drag.wasDrag())onSelect(appointments.find(x=>x.id===a.id)!);}}>
      <strong>{a.patientName}</strong>
      {!!a.adminNotes?.trim()&&<CardIcon label="Hay nota de la clínica" className="text-amber-400" icon={NotebookPen}/>}
      {!!a.patientNotes?.trim()&&<CardIcon label="Hay nota del cliente" className="text-sky-400" icon={MessageSquareText}/>}
      {a.status!=="confirmed"&&<AppointmentStatusBadge status={a.status}/>}
      {a.status==="confirmed"&&(a.rescheduleRequestedAt?<CardIcon label="WhatsApp: cambio de cita solicitado" className="text-rose-400" icon={CalendarClock}/>:a.patientConfirmedAt?<CardIcon label="WhatsApp: asistencia confirmada" className="text-emerald-400" icon={CheckCheck}/>:null)}
     </button>)}
     {!busy&&(blocked?<span className="agenda-free">Bloqueado</span>:!inHours?null:`${day}T${clock(start)}`>current
      ?<button type="button" className="agenda-free" aria-label={`Nueva cita a las ${clock(start)}`} onClick={()=>onNew(`${day}T${clock(start)}`)}>Libre</button>
      :<span className="agenda-free">Libre</span>)}
    </div>
   </div>;
  })}
  </div>)}
 </div>
 {cancelled.length>0&&<div className="agenda-cancelled">
  <h4>Citas canceladas</h4>
  <div>{cancelled.map(a=><button key={a.id} type="button" className="agenda-card" data-status={a.status} aria-label={`Gestionar cita cancelada de ${a.patientName}`} onClick={()=>onSelect(appointments.find(x=>x.id===a.id)!)}>
   <span className="agenda-card-time">{clock(a.from)}–{clock(a.to%1440)}</span>
   <strong>{a.patientName}</strong>
   <AppointmentStatusBadge status={a.status}/>
  </button>)}</div>
 </div>}
 </>;
}
