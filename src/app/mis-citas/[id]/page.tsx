import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { notFound } from "next/navigation";
import { db } from "@/server/db";
import { requirePatient } from "@/server/identity/guards";
import { detail,publicReadiness } from "@/server/services/scheduling";
import { BusinessError } from "@/server/services/errors";
import { cardDate } from "@/server/services/time";
import CancelButton from "./cancel";
import Reschedule from "./reschedule";
import Notes from "./notes";
export const metadata={title:"Detalle de cita",description:"Detalle de cita"};
export const dynamic="force-dynamic";
export default async function AppointmentPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{confirmada?:string}>}){
 const actor=await requirePatient(),{id}=await params;
 let data;
 try{data=await detail(db(),{id:Number(actor.id),role:actor.role},id);}catch(e){if(e instanceof BusinessError&&e.status===404)notFound();throw e;}
 const a=data.appointment;
 const when=cardDate(new Date(a.startsAt),a.patientTimezone),ready=await publicReadiness(db());
 const title=a.status==="cancelled"?"Cita cancelada":(await searchParams).confirmada?"Cita confirmada":null;
 return <section className="detail">{title&&<h1>{title}</h1>}
 <p className="appointment-when">{a.status!=="cancelled"&&<span>Cita Reservada para:</span>}{when.day} - {when.time}<br/>{when.date}</p>
 {a.canReschedule&&ready.enabled&&<Reschedule key={a.id} id={a.id} startsAt={a.startsAt} timezone={ready.clinicTimezone}/>}
 <div className="actions"><Button asChild variant="secondary"><Link href="/mis-citas" className="text-foreground! no-underline!"><ArrowLeft size={16} aria-hidden="true"/>Volver</Link></Button>{a.canCancel&&<CancelButton id={a.id} when={`${when.day} - ${when.time}, ${when.date}`}/>}</div>
 {a.rescheduledTo&&<Link href={`/mis-citas/${a.rescheduledTo}`}>Ver la nueva cita</Link>}
 {a.status==="confirmed"&&new Date(a.startsAt)>new Date()?<Notes key={"notas-"+a.id} id={a.id} initial={a.patientNotes??""}/>:a.patientNotes&&<section><h2>Tus notas</h2><p className="whitespace-pre-wrap">{a.patientNotes}</p></section>}
 </section>;
}
