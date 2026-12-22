import { AppointmentStatusBadge } from "@/components/appointment-status-badge";

type Range={resourceId:string;startsAt:string;endsAt:string};
type Entry=Range&{id:string;patientName:string;status:string;patientConfirmedAt:string|null;rescheduleRequestedAt:string|null};

const minutes=(value:string)=>Number(value.slice(11,13))*60+Number(value.slice(14,16));
const clock=(total:number)=>`${String(Math.floor(total/60)).padStart(2,"0")}:${String(total%60).padStart(2,"0")}`;

/** Horario de un día: horas en filas y cada cita como tarjeta en su hueco (la clínica es una sola agenda). */
export function AgendaGrid<T extends Entry>({day,step,hours,appointments,blocks,local,onSelect}:{
 day:string;step:number;hours:Range[];appointments:T[];blocks:Range[];local:(iso:string)=>string;onSelect:(appointment:T)=>void;
}){
 const onDay=(r:{startsAt:string})=>local(r.startsAt).startsWith(day);
 const open=hours.filter(onDay).map(h=>({resourceId:h.resourceId,from:minutes(local(h.startsAt)),to:local(h.endsAt).startsWith(day)?minutes(local(h.endsAt)):1440}));
 const booked=appointments.filter(onDay).map(a=>({...a,from:minutes(local(a.startsAt)),to:local(a.endsAt).startsWith(day)?minutes(local(a.endsAt)):1440}));
 const starts=new Set<number>();
 for(const h of open)for(let t=h.from;t+step<=h.to;t+=step)starts.add(t);
 // Citas fuera del horario actual (p. ej. si el horario cambió) reciben su propia fila.
 for(const a of booked)if(![...starts].some(t=>t<=a.from&&a.from<t+step))starts.add(a.from);
 const rows=[...starts].sort((a,b)=>a-b);
 if(!rows.length)return null;
 // Cuatro bloques consecutivos; el CSS los coloca en 4, 2 o 1 columnas según la pantalla.
 const size=Math.ceil(rows.length/4);
 const groups=Array.from({length:Math.ceil(rows.length/size)},(_,i)=>rows.slice(i*size,(i+1)*size));
 return <div className="agenda-blocks">
  {groups.map((group,g)=><div key={group[0]} className="agenda-grid">
  {group.map((start,index)=>{
   const next=rows[g*size+index+1]??1440,end=Math.min(start+step,next);
   const cards=booked.filter(a=>a.from>=start&&a.from<next);
   const busy=booked.some(a=>a.status!=="cancelled"&&a.from<end&&a.to>start);
   const blocked=blocks.some(b=>local(b.startsAt)<`${day}T${clock(end)}`&&local(b.endsAt)>`${day}T${clock(start)}`);
   const inHours=open.some(h=>h.from<=start&&start+step<=h.to);
   return <div key={start} className={index&&start>group[index-1]+step?"agenda-row agenda-row-gap":"agenda-row"}>
    <time className="agenda-time">{clock(start)}</time>
    <div className="agenda-cell">
     {cards.map(a=><button key={a.id} type="button" className="agenda-card" data-status={a.status} aria-label={`Gestionar cita de ${a.patientName}`} onClick={()=>onSelect(appointments.find(x=>x.id===a.id)!)}>
      <span className="agenda-card-time">{clock(a.from)}–{clock(a.to%1440)}</span>
      <strong>{a.patientName}</strong>
      <AppointmentStatusBadge status={a.status}/>
      {a.status==="confirmed"&&(a.rescheduleRequestedAt?<span>WhatsApp: cambio de cita solicitado</span>:a.patientConfirmedAt?<span>WhatsApp: asistencia confirmada</span>:null)}
     </button>)}
     {!busy&&(blocked?<span className="agenda-free">Bloqueado</span>:inHours?<span className="agenda-free">Libre</span>:null)}
    </div>
   </div>;
  })}
  </div>)}
 </div>;
}
