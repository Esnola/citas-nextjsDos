import "server-only";
import type { Pool } from "pg";
import { env } from "../env";
import { sendWawp,type wawpRequest } from "../integrations/wawp";
import { appointmentCode } from "./appointment-code";
import { rescheduleUrl } from "./notifications";

function at(value:unknown,path:string):unknown {
  return path.split(".").reduce<unknown>((v,k)=>v && typeof v==="object" ? (v as Record<string,unknown>)[k] : undefined,value);
}
// Solo un «1», un «2» o una fila del menú, escritos por otra persona en un chat individual.
export function readReply(value:unknown){
  const m=at(value,"payload")??at(value,"data");
  const body=at(m,"body"),from=at(m,"from");
  // Una fila del menú «Ver opciones» llega como texto con su título.
  const menu=typeof body==="string"?/^\s*(confirmar asistencia|cambiar cita)\s*$/i.exec(body)?.[1].toLowerCase():undefined;
  const choice=menu?(menu==="cambiar cita"?"2":"1"):typeof body==="string"?/^\s*([12])\s*[.)]?\s*$/.exec(body)?.[1]:undefined;
  const phone=typeof from==="string"?/^([1-9]\d{7,14})@c\.us$/.exec(from)?.[1]:undefined;
  if(at(m,"fromMe")!==true)console.log("wawp entrante",typeof body,choice?"es-1-o-2":"otro-texto",
    typeof from==="string"?from.split("@")[1]??"sin-arroba":typeof from,typeof at(m,"fromMe"),
    "campos:"+Object.keys(at(m,"_data.Message")??at(m,"_data.message")??{}).join(","));
  const id=at(m,"id")??at(m,"id._serialized");
  // «message» y «message.any» traen el mismo mensaje: su clave evita contarlo dos veces.
  const key=typeof id==="string"?id.split("_")[2]??id:undefined;
  return choice && phone && key && at(m,"fromMe")===false ? {phone:"+"+phone,choice:Number(choice),key} : null;
}
function textRequest(recipient:string,message:string):ReturnType<typeof wawpRequest>{
  return {path:"/v2/send/text",templateVersion:"reply-answer-v1",body:{
    instance_id:env().WAWP_INSTANCE_ID,access_token:env().WAWP_ACCESS_TOKEN,chatId:recipient.slice(1)+"@c.us",
    message,message_type:"transactional",respect_opt_out:true}};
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
  // Bajo cerrojo: «message» y «message.any» repiten el mismo mensaje.
  const c=await pool.connect();
  try{
    await c.query("BEGIN");
    await c.query("SELECT pg_advisory_xact_lock(731042,1)");
    const seen=await c.query("SELECT 1 FROM audit_events WHERE action='wawp.reply' AND changes->>'message'=$1",[reply.key]);
    if(seen.rowCount){await c.query("COMMIT");return {ignored:true};}
    await c.query("INSERT INTO audit_events(system_actor,action,entity,entity_id,changes) VALUES('wawp','wawp.reply','notification',$1,$2)",[n.id,{choice:reply.choice,message:reply.key}]);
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
  if(reply.choice===1){
    await pool.query("UPDATE appointments SET patient_confirmed_at=clock_timestamp(),reschedule_requested_at=NULL WHERE id=$1",[n.appointment]);
    await say("¡Gracias! Asistencia confirmada.");
    return {processed:true};
  }
  const sent=await say(`Aquí puedes cambiar tu cita: ${rescheduleUrl({id:n.appointment,version:n.version,starts_at:n.starts_at},n.hours)}`);
  // Si el enlace no sale (tope diario de enlaces), va el código con los pasos, sin enlace.
  if(sent.outcome!=="accepted")await say(`Para cambiar tu cita:\n1. Entra en la web de la clínica y abre «Cambiar cita con un código».\n2. Escribe este código: ${appointmentCode({id:n.appointment,version:n.version})}\n3. Elige el nuevo día y hora.`);
  return {processed:true};
}
