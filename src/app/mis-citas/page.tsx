import { CalendarCog } from "lucide-react";
import Link from "next/link";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { requirePatient } from "@/server/identity/guards";
import { list,publicReadiness } from "@/server/services/scheduling";
import { cardDate } from "@/server/services/time";
import { NewAppointment } from "@/components/new-appointment";
import { CancelToast } from "./cancel-toast";
import { ChangedToast } from "./changed-toast";
import { PastAppointments } from "./past-appointments";
export const metadata={title:"Mis citas",description:"Mis citas"};
export const dynamic="force-dynamic";
export default async function Appointments({searchParams}:{searchParams:Promise<{cursor?:string;nueva?:string}>}){
 const actor=await requirePatient();
 const query=await searchParams;
 const ready=await publicReadiness(db());
 const data=await list(db(),{id:Number(actor.id),role:actor.role},{upcoming:"true",status:"confirmed",...(query.cursor?{cursor:query.cursor}:{})},env().AUTH_SECRET);
 // Pasadas, la más reciente primero; las canceladas no salen.
 const past=(await db().query<{id:string;starts_at:Date;patient_timezone:string}>("SELECT id,starts_at,patient_timezone FROM appointments WHERE patient_id=$1 AND starts_at<clock_timestamp() AND status<>'cancelled' ORDER BY starts_at DESC,id LIMIT 100",[Number(actor.id)])).rows.map(a=>({id:a.id,...cardDate(a.starts_at,a.patient_timezone)}));
 const name=(await db().query<{name:string|null}>("SELECT name FROM users WHERE id=$1",[Number(actor.id)])).rows[0]?.name?.trim();
    return (
        <section>
            <CancelToast />
            <ChangedToast />
            <div className="flex flex-wrap items-center justify-between">
                <div className="flex flex-col items-center">
                <h1 className="text-primary text-2xl !m-0 !mt-6">{name || "Mis citas"}</h1>
                <p className="text-primary text-sm">Aquí se muestran tus citas.</p>
                </div>
                <NewAppointment
                    enabled={ready.enabled}
                    channels={ready.channels}
                    clinicTimezone={ready.clinicTimezone}
                    defaultOpen={query.nueva === "1"}
                />
                {past.length > 0 && <PastAppointments items={past} />}
            </div>
            {data.items.length ? (
                <div className="appointment-list">
                    {data.items.map((a) => {
                        const when = cardDate(
                            new Date(a.startsAt),
                            a.patientTimezone,
                        );
                        return (
                            <article key={a.id}>
                                <h2>
                                    {when.day} - {when.time}
                                    <br />
                                    {when.date}
                                </h2>
                                <Link href={`/mis-citas/${a.id}`}>
                                    <CalendarCog size={16} aria-hidden="true" />
                                    Gestionar
                                </Link>
                            </article>
                        );
                    })}
                </div>
            ) : (
                <p className="my-8">No tienes citas próximas.</p>
            )}
            {data.nextCursor && (
                <Link
                    href={
                        "/mis-citas?cursor=" +
                        encodeURIComponent(data.nextCursor)
                    }
                >
                    Más citas
                </Link>
            )}
        </section>
    );
}
