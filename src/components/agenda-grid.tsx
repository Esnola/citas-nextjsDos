import type { CSSProperties } from "react";
import { AppointmentStatusBadge } from "@/components/appointment-status-badge";

type Range={resourceId:string;startsAt:string;endsAt:string};
type Entry=Range&{id:string;patientName:string;status:string;patientConfirmedAt:string|null;rescheduleRequestedAt:string|null};

const minutes=(value:string)=>Number(value.slice(11,13))*60+Number(value.slice(14,16));
const clock=(total:number)=>`${String(Math.floor(total/60)).padStart(2,"0")}:${String(total%60).padStart(2,"0")}`;

/** Horario de un día: horas en filas, recursos en columnas y cada cita como tarjeta en su hueco. */
export function AgendaGrid<T extends Entry>({day,step,resources,hours,appointments,shown,blocks,local,onSelect}:{
 day:string;step:number;resources:{id:string;name:string}[];hours:Range[];appointments:T[];shown:T[];blocks:Range[];local:(iso:string)=>string;onSelect:(appointment:T)=>void;
}){
 const onDay=(r:{startsAt:string})=>local(r.startsAt).startsWith(day);
 const open=hours.filter(onDay).map(h=>({resourceId:h.resourceId,from:minutes(local(h.startsAt)),to:local(h.endsAt).startsWith(day)?minutes(local(h.endsAt)):1440}));
 const booked=appointments.filter(onDay).map(a=>({...a,from:minutes(local(a.startsAt)),to:local(a.endsAt).startsWith(day)?minutes(local(a.endsAt)):1440}));
 const columns=resources.filter(r=>open.some(h=>h.resourceId===r.id)||booked.some(a=>a.resourceId===r.id));
 const starts=new Set<number>();
 for(const h of open)if(columns.some(c=>c.id===h.resourceId))for(let t=h.from;t+step<=h.to;t+=step)starts.add(t);
 // Citas fuera del horario actual (p. ej. si el horario cambió) reciben su propia fila.
 for(const a of booked)if(![...starts].some(t=>t<=a.from&&a.from<t+step))starts.add(a.from);
 const rows=[...starts].sort((a,b)=>a-b);
 if(!rows.length)return null;
 const visibleIds=new Set(shown.map(a=>a.id));
 return <div className="agenda-grid-scroll"><div className="agenda-grid" style={{"--columns":columns.length} as CSSProperties}>
  <span/>{columns.map(c=><strong key={c.id} className="agenda-grid-head">{c.name}</strong>)}
  {rows.map((start,index)=>{
   const next=rows[index+1]??1440,end=Math.min(start+step,next);
   return <div key={start} className={index&&start>rows[index-1]+step?"agenda-row agenda-row-gap":"agenda-row"}>
    <time className="agenda-time">{clock(start)}</time>
    {columns.map(c=>{
     const here=booked.filter(a=>a.resourceId===c.id&&a.from>=start&&a.from<next);
     const cards=here.filter(a=>visibleIds.has(a.id));
     const busy=booked.some(a=>a.resourceId===c.id&&a.status!=="cancelled"&&a.from<end&&a.to>start);
     const blocked=blocks.some(b=>b.resourceId===c.id&&local(b.startsAt)<`${day}T${clock(end)}`&&local(b.endsAt)>`${day}T${clock(start)}`);
     const inHours=open.some(h=>h.resourceId===c.id&&h.from<=start&&start+step<=h.to);
     return <div key={c.id} className="agenda-cell">
      {cards.map(a=><button key={a.id} type="button" className="agenda-card" data-status={a.status} aria-label={`Gestionar cita de ${a.patientName}`} onClick={()=>onSelect(appointments.find(x=>x.id===a.id)!)}>
       <span className="agenda-card-time">{clock(a.from)}–{clock(a.to%1440)}</span>
       <strong>{a.patientName}</strong>
       <AppointmentStatusBadge status={a.status}/>
       {a.status==="confirmed"&&(a.rescheduleRequestedAt?<span>WhatsApp: cambio de cita solicitado</span>:a.patientConfirmedAt?<span>WhatsApp: asistencia confirmada</span>:null)}
      </button>)}
      {!busy&&(blocked?<span className="agenda-free">Bloqueado</span>:inHours?<span className="agenda-free">Libre</span>:null)}
     </div>;
    })}
   </div>;
  })}
 </div></div>;
}
