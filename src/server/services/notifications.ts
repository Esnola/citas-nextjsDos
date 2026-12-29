import { showPhone } from "../../lib/phone";
import { createHash, randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { z } from "zod";
import type { Appointment,Settings } from "../repositories/scheduling";
import { addMinutes,notBeforeReminderHour } from "./time";
import { getTemplate } from "./message-templates";
import { renderMessage,renderedContentSchema,type RenderedContent } from "@/lib/message-templates";
import { formatInTimeZone } from "./notification-time";
import { env } from "../env";
import { trackOutgoing } from "./conversations";
import { clinicRecipients } from "./clinic-recipients";
import { issueRescheduleCapability } from "./reschedule-capability";
export function canonicalOffsets(values:number[]){return [...new Set(values)].sort((a,b)=>a-b);}
export function rescheduleUrl(a:Pick<Appointment,"id"|"version"|"starts_at">,appUrl=env().AUTH_URL){
 const expires=Math.floor(a.starts_at.getTime()/1000);
 const token=issueRescheduleCapability({id:a.id,version:a.version,expires},env().AUTH_SECRET);
 return new URL(`/c/${token}`,appUrl).href;
}
function clinicMessage(a:Appointment,s:Settings,intro:string):RenderedContent{
 return renderedContentSchema.parse({
  subject:"Aviso de cita",templateVersion:"clinic-5b-v1",buttons:[],
  message:`${intro}\nPaciente: ${a.patient_name}\nFecha actual: ${formatInTimeZone(a.starts_at,s.timezone,"date")}\nHora actual: ${formatInTimeZone(a.starts_at,s.timezone,"time")}\nTeléfono: ${showPhone(a.phone_snapshot)}`,
 });
}
export async function enqueueChangeRequest(c:PoolClient,a:Appointment,s:Settings,eventId:string,now:Date){
 const rendered=clinicMessage(a,s,"Solicitud de cambio de cita.");
 // Enqueue only; the dispatcher rechecks center config, channel and exact allowlist.
 for(const target of await clinicRecipients(s,false)){
  const hash=createHash("sha256").update(target.recipient).digest("hex");
  await c.query(`INSERT INTO notifications(appointment_id,event_id,kind,channel,recipient,clinic_contact_id,template,
   payload,scheduled_for,dedupe_key,rendered_content,template_version)
   VALUES($1,$2,'clinic_notice',$3,$4,$5,'clinic_notice',$6,$7,$8,$9,$10)
   ON CONFLICT(dedupe_key) DO NOTHING`,
   [a.id,eventId,target.channel,target.recipient,null,
    {appointmentId:a.id,clinicSettingsRecipient:true},now,
    `change-request:${a.id}:${target.channel}:${hash}`,rendered,rendered.templateVersion]);
 }
}
export async function invalidate(c:PoolClient,id:string){
 // Row ordering is deterministic after appointment locks, shared with authorize.
 await c.query("SELECT id FROM notifications WHERE appointment_id=$1 ORDER BY id FOR UPDATE",[id]);
 await c.query(`UPDATE notifications SET status=CASE WHEN status IN ('sending','unknown') THEN status ELSE 'cancelled' END,
 cancel_requested_at=clock_timestamp(),terminal_at=CASE WHEN status IN ('sending','unknown') THEN terminal_at ELSE clock_timestamp() END,
 terminal_reason='appointment_changed',updated_at=clock_timestamp()
 WHERE appointment_id=$1 AND channel<>'calendar' AND status IN ('pending','failed','sending','unknown')`,[id]);
}
export async function enqueue(c:PoolClient,a:Appointment,s:Settings,eventId:string,now:Date,kind:"confirmation"|"cancellation"|"reschedule",silent=false){
 const payload={appointmentId:a.id,startsAt:a.starts_at.toISOString(),endsAt:a.ends_at.toISOString(),clinicTimezone:s.timezone,patientTimezone:a.patient_timezone};
 const jobs:{channel:string;recipient:string;patientId:number|null;contactId:string|null;kind:string;offset:number|null;at:Date}[]=[];
 // La decisión del paciente en la cita manda sobre el interruptor general.
 const hourOn=a.hour_reminder??s.hour_reminder_enabled;
 const offsets=canonicalOffsets(s.reminder_offsets_minutes).filter(offset=>offset>=1440||hourOn);
 for(const channel of a.booking_channels){
  if(channel!=="whatsapp")continue;
  // silent: skip only the immediate notice; reminders stay scheduled.
  if(!silent)jobs.push({channel,recipient:channel==="email"?a.email_snapshot:a.phone_snapshot,patientId:a.patient_id,contactId:null,kind,offset:null,at:now});
  if(kind!=="cancellation") for(const offset of offsets){
   const at=addMinutes(a.starts_at,-offset);
   if(at<now)continue;
   // Si cae de madrugada se retrasa a las 08:00; si la cita es antes, no se envía. Uno solo por hora de envío.
   const sendAt=notBeforeReminderHour(at,s.timezone);
   if(sendAt<a.starts_at && !jobs.some(j=>j.kind==="reminder"&&j.channel===channel&&+j.at===+sendAt)) jobs.push({channel,recipient:channel==="email"?a.email_snapshot:a.phone_snapshot,patientId:a.patient_id,contactId:null,kind:"reminder",offset,at:sendAt});
  }
 }
 for(const target of await clinicRecipients(s)){if(target.channel==="whatsapp")continue;jobs.push({channel:target.channel,recipient:target.recipient,patientId:null,contactId:null,kind:"clinic_notice",offset:null,at:now});}
 const before=a.rescheduled_from?z.object({starts_at:z.date()}).parse((await c.query("SELECT starts_at FROM appointments WHERE id=$1",[a.rescheduled_from])).rows[0]).starts_at:null;
 for(const job of jobs){
  const hash=createHash("sha256").update(job.recipient).digest("hex");
  const key=`appointment:${a.id}:event:${eventId}:${job.kind}:${job.channel}:${hash}:${job.offset??"now"}`;
  let rendered:RenderedContent|null=null,renderFailed=false;
  const notificationId=randomUUID();
  if(job.kind===kind || job.kind==="reminder")try{rendered=renderMessage(await getTemplate(c,job.offset!==null&&job.offset<1440?"reminder_hours":job.kind,job.channel), {
   appointmentId:a.id,
   patientName:a.patient_name,clinicName:s.clinic_name,clinicAddress:s.clinic_address,
   dateLabel:formatInTimeZone(a.starts_at,s.timezone,"date"),timeLabel:formatInTimeZone(a.starts_at,s.timezone,"time"),
   ...(before?{previousDateLabel:formatInTimeZone(before,s.timezone,"date"),previousTimeLabel:formatInTimeZone(before,s.timezone,"time")}:{}),
   manageUrl:(u=>u.startsWith("https://")?u:"")(kind!=="cancellation"?rescheduleUrl(a):new URL("/mis-citas/"+a.id,env().AUTH_URL).href),
  },notificationId);}catch{renderFailed=true;}
  const inserted=await c.query(`INSERT INTO notifications(appointment_id,event_id,kind,channel,recipient,patient_id,clinic_contact_id,template,payload,scheduled_for,dedupe_key,rendered_content,template_version,id)
   VALUES($1,$2,$3,$4,$5,$6,$7,$3,$8,$9,$10,$11,$12,$13) ON CONFLICT(dedupe_key) DO NOTHING RETURNING id`,
   [a.id,eventId,job.kind,job.channel,job.recipient,job.patientId,job.contactId,{...payload,...(job.kind==="clinic_notice"?{clinicSettingsRecipient:true}:{}),...(job.offset===null?{}:{offsetMinutes:job.offset})},job.at,key,rendered,rendered?.templateVersion??null,notificationId]);
  if(inserted.rows[0] && renderFailed) await c.query("UPDATE notifications SET status='failed',terminal_at=clock_timestamp(),terminal_reason='template_render_invalid',last_error_code='template_render_invalid' WHERE id=$1",[inserted.rows[0].id]);
  if(inserted.rows[0] && rendered && job.channel==="whatsapp") await trackOutgoing(c,inserted.rows[0].id,job.recipient,rendered,now);
 }
 if(kind!=="cancellation" && offsets.some(offset=>offset<1440) && addMinutes(a.starts_at,-Math.min(...offsets))<now) await c.query("UPDATE appointments SET notification_exception_reason='two_hour_reminder_unavailable' WHERE id=$1",[a.id]);
}
export async function summaries(c:PoolClient,id:string,actor:number){
 const rows=z.array(z.object({id:z.uuid(),channel:z.string(),kind:z.string(),scheduled_for:z.date(),status:z.string()})).parse((await c.query("SELECT id,channel,kind,scheduled_for,status FROM notifications WHERE appointment_id=$1 AND patient_id=$2 ORDER BY scheduled_for,id",[id,actor])).rows);
 return rows.map(n=>({id:n.id,channel:n.channel,kind:n.kind,scheduledFor:n.scheduled_for.toISOString(),status:n.status}));
}
