import "server-only";
import type { Pool } from "pg";
import { env } from "../env";
import { sendWawp,type wawpRequest } from "../integrations/wawp";
import { BusinessError } from "./errors";
import { moveByWhatsApp,offerSlots } from "./scheduling";

function at(value:unknown,path:string):unknown {
  return path.split(".").reduce<unknown>((v,k)=>v && typeof v==="object" ? (v as Record<string,unknown>)[k] : undefined,value);
}
// Solo un número del 1 al 4 escrito por otra persona en un chat individual.
export function readReply(value:unknown){
  const m=at(value,"payload")??at(value,"data");
  const body=at(m,"body"),from=at(m,"from");
  // Una fila del menú «Ver opciones» llega como texto con su título.
  const menu=typeof body==="string"?/^\s*(confirmar asistencia|cambiar cita)\s*$/i.exec(body)?.[1].toLowerCase():undefined;
  const choice=menu?(menu==="cambiar cita"?"2":"1"):typeof body==="string"?/^\s*([1-4])\s*[.)]?\s*$/.exec(body)?.[1]:undefined;
  const phone=typeof from==="string"?/^([1-9]\d{7,14})@c\.us$/.exec(from)?.[1]:undefined;
  if(at(m,"fromMe")!==true)console.log("wawp entrante",typeof body,choice?"es-numero":"otro-texto",
    typeof from==="string"?from.split("@")[1]??"sin-arroba":typeof from,typeof at(m,"fromMe"),
    "campos:"+Object.keys(at(m,"_data.Message")??at(m,"_data.message")??{}).join(","));
  const id=at(m,"id")??at(m,"id._serialized");
  // «message» y «message.any» traen el mismo mensaje: su clave evita contarlo dos veces.
  const key=typeof id==="string"?id.split("_")[2]??id:undefined;
  return choice && phone && key && at(m,"fromMe")===false ? {phone:"+"+phone,choice:Number(choice),key,menu:!!menu} : null;
}
function textRequest(recipient:string,message:string):ReturnType<typeof wawpRequest>{
  return {path:"/v2/send/text",templateVersion:"reply-answer-v1",body:{
    instance_id:env().WAWP_INSTANCE_ID,access_token:env().WAWP_ACCESS_TOKEN,chatId:recipient.slice(1)+"@c.us",
    message,message_type:"transactional",respect_opt_out:true}};
}
function when(date:Date,zone:string){
  return new Intl.DateTimeFormat("es-ES",{timeZone:zone,weekday:"long",day:"numeric",month:"long",hour:"2-digit",minute:"2-digit",hour12:false}).format(date);
}
export async function receiveReply(pool:Pool,value:unknown){
  const reply=readReply(value);
  if(!reply)return null;
  const e=env();
  // Fuera de producción los avisos van a DESARROLLO_PHONE: su respuesta vale para el último enviado.
  const dev=e.APP_ENV!=="production" && reply.phone===e.DESARROLLO_PHONE;
  if(e.APP_ENV!=="production" && !dev)return null;
  const n=(await pool.query(`SELECT n.id,n.recipient,n.payload->>'startsAt' AS starts,a.id AS appointment,a.version,a.status,a.starts_at,s.cancellation_window_hours AS hours
    FROM notifications n JOIN appointments a ON a.id=n.appointment_id CROSS JOIN app_settings s
    WHERE s.id=1 AND n.channel='whatsapp' AND n.kind IN ('confirmation','reschedule','reminder') AND n.accepted_at IS NOT NULL
      AND a.status='confirmed' AND a.starts_at>clock_timestamp() AND ($2::boolean OR n.recipient=$1)
    ORDER BY n.accepted_at DESC LIMIT 1`,[reply.phone,dev])).rows[0];
  if(!n){console.log("wawp respuesta sin cita a la que aplicar");return null;}
  if(!e.NOTIFICATIONS_ENABLED && !e.TEST_PHONE_ALLOWLIST.includes(n.recipient))return {ignored:true};
  // Bajo cerrojo: descarta repeticiones y mira si hay una oferta de huecos pendiente para este aviso.
  const c=await pool.connect();
  let offer:{slots:string[];page:number;age:number}|undefined;
  try{
    await c.query("BEGIN");
    await c.query("SELECT pg_advisory_xact_lock(731042,1)");
    const seen=await c.query("SELECT 1 FROM audit_events WHERE action='wawp.reply' AND changes->>'message'=$1",[reply.key]);
    if(seen.rowCount){await c.query("COMMIT");return {ignored:true};}
    await c.query("INSERT INTO audit_events(system_actor,action,entity,entity_id,changes) VALUES('wawp','wawp.reply','notification',$1,$2)",[n.id,{choice:reply.choice,message:reply.key}]);
    const last=(await c.query(`SELECT changes,extract(epoch FROM clock_timestamp()-created_at)::float AS age FROM audit_events
      WHERE action='wawp.offer' AND entity_id=$1 AND created_at>clock_timestamp()-interval '24 hours' ORDER BY id DESC LIMIT 1`,[n.id])).rows[0];
    if(last)offer={...last.changes,age:last.age};
    await c.query("COMMIT");
  }catch(error){await c.query("ROLLBACK");throw error;}finally{c.release();}
  const current=n.status==="confirmed" && n.starts_at>new Date() && new Date(n.starts).getTime()===n.starts_at.getTime();
  // Fuera de producción nunca se escribe a pacientes reales.
  const to=e.APP_ENV!=="production"?e.DESARROLLO_PHONE:n.recipient as string;
  if(!to)return {ignored:true};
  const say=async(message:string)=>{
    const result=await sendWawp(textRequest(to,message),to);
    console.log("wawp contestación",result.outcome,result.errorCode??"");
    return result;
  };
  if(!current){await say("Esa cita ya ha cambiado o ha pasado. Si necesitas algo, contacta con la clínica.");return {processed:true};}
  const offerPage=async(page:number,intro:string)=>{
    const found=await offerSlots(pool,n.appointment,page);
    const contact=`contacta con la clínica${found.phone?` (${found.phone})`:""}`;
    if(!found.slots.length){await say(`No hay más huecos libres. Para cambiar tu cita, ${contact}.`);return;}
    await pool.query("INSERT INTO audit_events(system_actor,action,entity,entity_id,changes) VALUES('wawp','wawp.offer','notification',$1,$2)",[n.id,{slots:found.slots,page}]);
    const list=found.slots.map((slot,i)=>`${i+1}) ${when(new Date(slot),found.timezone)}`).join("\n");
    await say(`${intro}\n${list}\n4) Ver otras fechas\n\nResponde con el número. Tu cita del ${when(found.current,found.timezone)} no cambia hasta que elijas.`);
  };
  try{
    if(offer && !reply.menu){ // El menú nunca cuenta como número de hueco.
      // Un «2» repetido justo después de pedir el cambio no elige todavía el hueco 2.
      if(offer.age<15 && reply.choice===2 && offer.page===0)return {ignored:true};
      if(reply.choice===4){await offerPage(offer.page+1,"Más huecos libres:");return {processed:true};}
      const slot=offer.slots[reply.choice-1];
      if(!slot){await offerPage(offer.page,"Estos son los huecos libres:");return {processed:true};}
      const moved=await moveByWhatsApp(pool,n.appointment,slot);
      console.log("wawp cita movida");
      // Si el paciente tiene avisos por WhatsApp, el aviso de cambio ya lo confirma.
      if(!moved.notified)await say("Hecho: tu cita queda cambiada a la fecha que has elegido.");
      return {processed:true};
    }
    if(reply.choice===1){
      await pool.query("UPDATE appointments SET patient_confirmed_at=clock_timestamp(),reschedule_requested_at=NULL WHERE id=$1",[n.appointment]);
      await say("¡Gracias! Asistencia confirmada.");
    } else if(reply.choice===2)await offerPage(0,"Estos son los primeros huecos libres:");
  }catch(error){
    if(!(error instanceof BusinessError))throw error;
    console.log("wawp cambio rechazado",error.code);
    if(["SLOT_TAKEN","SLOT_UNAVAILABLE","TOO_SOON","TIME_IN_PAST"].includes(error.code))await offerPage(0,"Ese hueco ya no está libre. Estos sí:");
    else await say("Esta cita ya no se puede cambiar por WhatsApp. Contacta con la clínica.");
  }
  return {processed:true};
}
