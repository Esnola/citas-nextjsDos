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

// WhatsApp identifica muchos chats con un alias «@lid» en vez del teléfono.
// Public contract: https://api.wawp.net/en/docs (GET /v2/lids/{lid}).
async function phoneChat(lid:string,instanceId:string):Promise<string|undefined> {
  try {
    const q=new URLSearchParams({instance_id:instanceId,access_token:env().WAWP_ACCESS_TOKEN});
    const response=await fetch(`https://api.wawp.net/v2/lids/${lid}?${q}`,
      {redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5000)});
    if(!response.ok){await response.body?.cancel();return undefined;}
    const pn=str(at(await response.json(),"pn"));
    return pn && /^[1-9]\d{7,14}@c\.us$/.test(pn) ? pn : undefined;
  } catch { return undefined; } // Never log: the URL carries the token.
}

export async function logWawp(pool:Pool,value:unknown) {
  // El mismo webhook vale para cualquier número: se registra todo lo que llegue con el secreto.
  const received=str(at(value,"instance_id"),64);
  const instance=received && /^[A-Za-z0-9_-]+$/.test(received) ? received : env().WAWP_INSTANCE_ID;
  const current=instance===env().WAWP_INSTANCE_ID; // ¿Es la línea que envía ahora?
  const type=str(at(value,"event"),64)??"unknown";
  const m=at(value,"payload")??at(value,"data");
  const id=str(at(m,"id"))??str(at(m,"id._serialized"));
  const fromMe=at(m,"fromMe")??at(m,"id.fromMe")??(id?.startsWith("true_")?true:id?.startsWith("false_")?false:undefined);
  const raw=str(fromMe ? at(m,"to") : at(m,"from"))??str(at(m,"id.remote"))??id?.split("_")[1];
  const lid=raw && /^\d{5,20}@lid$/.test(raw) ? raw : undefined;
  const chat=(lid && await phoneChat(lid,instance))||raw;
  const phone=/^([1-9]\d{7,14})@c\.us$/.exec(chat??"")?.[1];
  const known=!!phone && !!(await pool.query(
    "SELECT 1 FROM conversations WHERE provider_chat_id=$1 UNION ALL SELECT 1 FROM users WHERE phone_e164=$2 UNION ALL SELECT 1 FROM notifications WHERE recipient=$2 LIMIT 1",
    [chat,"+"+phone])).rowCount;
  const entry={event:type,instance,chat,fromMe,messageId:id,ack:at(m,"ack"),ackName:str(at(m,"ackName"),32),
    messageType:str(at(m,"type"),64),timestamp:at(m,"timestamp"),sessionStatus:str(at(m,"status"),64),
    ...(known?{text:str(at(m,"body"),2000)}:{})};
  const hash=createHash("sha256").update(JSON.stringify(value)??"").digest("hex");
  await pool.query(`INSERT INTO integration_inbox(source,event_id,body_hash,type,result,http_status)
    VALUES('wawp-log',$1,$1,$2,$3,200) ON CONFLICT(source,event_id) DO NOTHING`,[hash,type,entry]);
  // El resto de la app trabaja con el teléfono: se sustituye el alias.
  return {type,known,current,value:lid && chat && chat!==lid ? JSON.parse(JSON.stringify(value).replaceAll(lid,chat)) as unknown : value};
}
