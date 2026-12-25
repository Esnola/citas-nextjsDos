import "server-only";
import type { Pool } from "pg";
import { env } from "../env";
import { pollChange,pollConfirm,sendWawp,type wawpRequest } from "../integrations/wawp";
import { appointmentCode } from "./appointment-code";
import { rescheduleUrl } from "./notifications";

function at(value:unknown,path:string):unknown {
  return path.split(".").reduce<unknown>((v,k)=>v && typeof v==="object" ? (v as Record<string,unknown>)[k] : undefined,value);
}
const first=(m:unknown,paths:string[])=>paths.map(p=>at(m,p)).find(x=>x!==undefined && x!==null);
// Solo la estructura (nombres de campos), nunca valores: para ajustar si Wawp manda otro formato.
function shape(v:unknown,depth=0):unknown {
  if(!v || typeof v!=="object" || depth>3)return typeof v;
  return Object.fromEntries(Object.entries(v as Record<string,unknown>).slice(0,20).map(([k,x])=>[k,shape(x,depth+1)]));
}
export function readPollVote(value:unknown){
  const m=at(value,"payload")??at(value,"data");
  const poll=first(m,["poll.id._serialized","poll.id.id","poll.id","pollId","pollMessageId","vote.parentMessage.id","parentMessageId"]);
  const votes=first(m,["vote.selectedOptions","selectedOptions","vote.votes","votes"]);
  const choice=(Array.isArray(votes)?votes:[]).map(x=>typeof x==="string"?x:at(x,"name")).find(x=>x===pollConfirm||x===pollChange) as string|undefined;
  const fromMe=first(m,["vote.fromMe"])===true;
  if(typeof poll!=="string"||!Array.isArray(votes)){console.warn("wawp poll.vote not recognised",JSON.stringify(shape(m)));return null;}
  return choice&&!fromMe?{poll,choice}:null;
}
function textRequest(recipient:string,message:string):ReturnType<typeof wawpRequest>{
  return {path:"/v2/send/text",templateVersion:"poll-reply-v1",body:{
    instance_id:env().WAWP_INSTANCE_ID,access_token:env().WAWP_ACCESS_TOKEN,chatId:recipient.slice(1)+"@c.us",
    message,message_type:"transactional",respect_opt_out:true}};
}
export async function receivePollVote(pool:Pool,value:unknown){
  const vote=readPollVote(value);
  if(!vote)return {ignored:true};
  const parts=vote.poll.split("_"),key=parts.length>2?parts[2]:vote.poll;
  const n=(await pool.query(`SELECT n.id,n.recipient,n.payload->>'startsAt' AS starts,a.id AS appointment,a.version,a.status,a.starts_at,s.cancellation_window_hours AS hours
    FROM notifications n JOIN appointments a ON a.id=n.appointment_id CROSS JOIN app_settings s
    WHERE s.id=1 AND n.channel='whatsapp' AND (n.external_message_id=$1 OR split_part(n.external_message_id,'_',3)=$2) LIMIT 1`,[vote.poll,key])).rows[0];
  if(!n)return {ignored:true};
  const e=env();
  if(!e.NOTIFICATIONS_ENABLED && !e.TEST_PHONE_ALLOWLIST.includes(n.recipient))return {ignored:true};
  // Wawp repite avisos: la misma elección no se contesta dos veces en 10 minutos.
  const c=await pool.connect();
  try{
    await c.query("BEGIN");
    await c.query("SELECT pg_advisory_xact_lock(731042,1)");
    const seen=await c.query("SELECT 1 FROM audit_events WHERE action='wawp.poll_vote' AND entity_id=$1 AND changes->>'choice'=$2 AND created_at>clock_timestamp()-interval '10 minutes'",[n.id,vote.choice]);
    if(seen.rowCount){await c.query("COMMIT");return {ignored:true};}
    await c.query("INSERT INTO audit_events(system_actor,action,entity,entity_id,changes) VALUES('wawp','wawp.poll_vote','notification',$1,$2)",[n.id,{choice:vote.choice}]);
    await c.query("COMMIT");
  }catch(error){await c.query("ROLLBACK");throw error;}finally{c.release();}
  const current=n.status==="confirmed" && n.starts_at>new Date() && new Date(n.starts).getTime()===n.starts_at.getTime();
  // Fuera de producción nunca se escribe a pacientes reales.
  const to=e.APP_ENV!=="production"?e.DESARROLLO_PHONE:n.recipient as string;
  if(!to)return {ignored:true};
  const say=(message:string)=>sendWawp(textRequest(to,message),to);
  if(!current){await say("Esa cita ya ha cambiado o ha pasado. Si necesitas algo, contacta con la clínica.");return {processed:true};}
  if(vote.choice===pollConfirm){
    await pool.query("UPDATE appointments SET patient_confirmed_at=clock_timestamp(),reschedule_requested_at=NULL WHERE id=$1",[n.appointment]);
    await say("¡Gracias! Asistencia confirmada.");
    return {processed:true};
  }
  const sent=await say(`Aquí puedes cambiar tu cita: ${rescheduleUrl({id:n.appointment,version:n.version,starts_at:n.starts_at},n.hours)}`);
  if(sent.outcome==="rejected")await say(`Para cambiar tu cita, entra en la web de la clínica, apartado «Cambiar cita», y escribe el código ${appointmentCode({id:n.appointment,version:n.version})}`);
  return {processed:true};
}
