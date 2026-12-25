import "server-only";
import { createHash } from "node:crypto";
import type { Pool } from "pg";
import { env } from "../env";

// Registro propio de la actividad de WhatsApp: integration_inbox, source='wawp-log'.
// El número enlazado puede tener chats ajenos a la clínica: de ellos solo se
// guardan los metadatos, nunca el texto.
function at(value:unknown,path:string):unknown {
  return path.split(".").reduce<unknown>((v,k)=>v && typeof v==="object" ? (v as Record<string,unknown>)[k] : undefined,value);
}
const str=(v:unknown,max=256)=>typeof v==="string" && v ? v.replaceAll("\u0000","").slice(0,max) : undefined;

export async function logWawp(pool:Pool,value:unknown) {
  const instance=at(value,"instance_id");
  if(instance!==undefined && String(instance)!==env().WAWP_INSTANCE_ID)return {type:"",known:false};
  const type=str(at(value,"event"),64)??"unknown";
  const m=at(value,"payload")??at(value,"data");
  const id=str(at(m,"id"))??str(at(m,"id._serialized"));
  const fromMe=at(m,"fromMe")??at(m,"id.fromMe")??(id?.startsWith("true_")?true:id?.startsWith("false_")?false:undefined);
  const chat=str(fromMe ? at(m,"to") : at(m,"from"))??str(at(m,"id.remote"))??id?.split("_")[1];
  const phone=/^([1-9]\d{7,14})@c\.us$/.exec(chat??"")?.[1];
  const known=!!phone && !!(await pool.query(
    "SELECT 1 FROM conversations WHERE provider_chat_id=$1 UNION ALL SELECT 1 FROM users WHERE phone_e164=$2 LIMIT 1",
    [chat,"+"+phone])).rowCount;
  const entry={event:type,chat,fromMe,messageId:id,ack:at(m,"ack"),ackName:str(at(m,"ackName"),32),
    messageType:str(at(m,"type"),64),timestamp:at(m,"timestamp"),sessionStatus:str(at(m,"status"),64),
    ...(known?{text:str(at(m,"body"),2000)}:{})};
  const hash=createHash("sha256").update(JSON.stringify(value)??"").digest("hex");
  await pool.query(`INSERT INTO integration_inbox(source,event_id,body_hash,type,result,http_status)
    VALUES('wawp-log',$1,$1,$2,$3,200) ON CONFLICT(source,event_id) DO NOTHING`,[hash,type,entry]);
  return {type,known};
}
