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
 const back=<Button asChild variant="secondary"><Link href="/mis-citas" className="text-foreground! no-underline!"><ArrowLeft size={16} aria-hidden="true"/>Volver</Link></Button>;
 const canMove=a.canReschedule&&ready.enabled;
 const cancel=a.canCancel?<CancelButton id={a.id} when={`${when.day} - ${when.time}, ${when.date}`}/>:null;
 return <section className="detail">{title&&<h1>{title}</h1>}
 <p className="appointment-when">{a.status!=="cancelled"&&<span>Cita Reservada para:</span>}{when.time} - {when.day} - {when.date.replace(/^(\d+) de (\p{L})(\p{L}*)/u,(_,d,first,rest)=>`${d} - ${first.toUpperCase()}${rest}`)}</p>
 {canMove?<Reschedule key={a.id} id={a.id} initialNotes={a.patientNotes??""} startsAt={a.startsAt} timezone={ready.clinicTimezone} back={back} cancel={cancel}/>:<div className="actions">{back}{cancel}</div>}
 {a.rescheduledTo&&<Link href={`/mis-citas/${a.rescheduledTo}`}>Ver la nueva cita</Link>}
 {canMove?null:a.status==="confirmed"&&new Date(a.startsAt)>new Date()?<Notes key={"notas-"+a.id} id={a.id} initial={a.patientNotes??""}/>:a.patientNotes&&<section><h2 className="font-bold">Indicaciones personales</h2><p className="whitespace-pre-wrap">{a.patientNotes}</p></section>}
 </section>;
}
