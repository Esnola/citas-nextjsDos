import { AppointmentStatusBadge } from "@/components/appointment-status-badge";
import Link from "next/link";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { requirePatient } from "@/server/identity/guards";
import { list } from "@/server/services/scheduling";
import { label } from "@/server/services/time";
export const metadata={title:"Mis citas",description:"Mis citas"};
export const dynamic="force-dynamic";
export default async function Appointments({searchParams}:{searchParams:Promise<{cursor?:string}>}){
 const actor=await requirePatient();
 const query=await searchParams;
 const data=await list(db(),{id:Number(actor.id),role:actor.role},{upcoming:"true",status:"confirmed",...(query.cursor?{cursor:query.cursor}:{})},env().AUTH_SECRET);
 return <section><p className="eyebrow">Tu espacio</p><h1>Mis citas</h1><p className="intro">Tus próximas citas, la más cercana primero.</p>{data.items.length?<div className="appointment-list">{data.items.map(a=><article key={a.id}><p className="muted"><AppointmentStatusBadge status={a.status}/></p><h2>{label(new Date(a.startsAt),a.patientTimezone)}</h2><Link href={`/mis-citas/${a.id}`}>Ver y gestionar cita →</Link></article>)}</div>:<p>No tienes citas próximas. <Link href="/reservar">Consultar horarios</Link></p>}{data.nextCursor&&<Link href={"/mis-citas?cursor="+encodeURIComponent(data.nextCursor)}>Más citas</Link>}</section>;
}
