import "server-only";
import type { Pool } from "pg";
import { env } from "../env";

// Lo que pide cambiar la cita. Se usa aquí (para resolver el alias) y al contestar.
export const CHANGE_REPLY=/^\s*([12]\s*[.)]?|«?\s*cambiar(\s+cita)?\s*»?\s*[.!]?)\s*$/i;

// Prepara cada aviso de Wawp: de qué línea viene y con qué teléfono. No guarda actividad.
function at(value:unknown,path:string):unknown {
  return path.split(".").reduce<unknown>((v,k)=>v && typeof v==="object" ? (v as Record<string,unknown>)[k] : undefined,value);
}
const str=(v:unknown,max=256)=>typeof v==="string" && v ? v.replaceAll("\u0000","").slice(0,max) : undefined;

// WhatsApp identifica muchos chats con un alias «@lid» en vez del teléfono.
// Public contract: https://api.wawp.net/en/docs (GET /v2/lids/{lid}).
const lids=new Map<string,string>();
async function phoneChat(lid:string,instanceId:string):Promise<string|undefined> {
  const cached=lids.get(lid);
  if(cached)return cached;
  try {
    const q=new URLSearchParams({instance_id:instanceId,access_token:env().WAWP_ACCESS_TOKEN});
    const response=await fetch(`https://api.wawp.net/v2/lids/${lid}?${q}`,
      {redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5000)});
    if(!response.ok){console.warn("wawp lid sin resolver",response.status);await response.body?.cancel();return undefined;}
    const pn=str(at(await response.json(),"pn"));
    if(!pn || !/^[1-9]\d{7,14}@c\.us$/.test(pn))return undefined;
    if(lids.size>500)lids.clear();
    lids.set(lid,pn);
    return pn;
  } catch { return undefined; } // Never log: the URL carries the token.
}
// El propio aviso suele traer el teléfono junto al alias: así no hay que preguntar a Wawp.
function altChat(m:unknown):string|undefined {
  for(const path of ["_data.Info.SenderAlt","_data.Info.RecipientAlt","_data.key.remoteJidAlt","_data.key.senderPn"]){
    const phone=/^([1-9]\d{7,14})(?::\d+)?@(?:s\.whatsapp\.net|c\.us)$/.exec(str(at(m,path))??"")?.[1];
    if(phone)return phone+"@c.us";
  }
  return undefined;
}

export async function readWawp(pool:Pool,value:unknown) {
  // El mismo webhook vale para cualquier número: se atiende todo lo que llegue con el secreto.
  const received=str(at(value,"instance_id"),64);
  const instance=received && /^[A-Za-z0-9_-]+$/.test(received) ? received : env().WAWP_INSTANCE_ID;
  const current=instance===env().WAWP_INSTANCE_ID; // ¿Es la línea que envía ahora?
  const type=str(at(value,"event"),64)??"unknown";
  const m=at(value,"payload")??at(value,"data");
  const id=str(at(m,"id"))??str(at(m,"id._serialized"));
  const fromMe=at(m,"fromMe")??at(m,"id.fromMe")??(id?.startsWith("true_")?true:id?.startsWith("false_")?false:undefined);
  const raw=str(fromMe ? at(m,"to") : at(m,"from"))??str(at(m,"id.remote"))??id?.split("_")[1];
  const lid=raw && /^\d{5,20}@lid$/.test(raw) ? raw : undefined;
  // Wawp limita mucho las consultas de alias y esta línea recibe chats personales:
  // solo se consulta para «Cambiar», un «1», un «2» o el menú (o con la recepción encendida). Los acuses salen de la BD.
  let resolved:string|undefined;
  if(lid && type==="message.ack"){
    const key=id?.split("_")[2];
    if(key)resolved=(await pool.query("SELECT split_part(external_message_id,'_',2) AS chat FROM notifications WHERE split_part(external_message_id,'_',3)=$1 LIMIT 1",[key])).rows[0]?.chat;
  } else if(lid){
    const answer=!fromMe && CHANGE_REPLY.test(str(at(m,"body"))??"");
    if(answer || env().WHATSAPP_INBOUND_ENABLED)resolved=altChat(m)??await phoneChat(lid,instance);
  }
  const chat=resolved??raw;
  const phone=/^([1-9]\d{7,14})@c\.us$/.exec(chat??"")?.[1];
  const known=!!phone && !!(await pool.query(
    "SELECT 1 FROM conversations WHERE provider_chat_id=$1 UNION ALL SELECT 1 FROM users WHERE phone_e164=$2 UNION ALL SELECT 1 FROM notifications WHERE recipient=$2 LIMIT 1",
    [chat,"+"+phone])).rowCount;
  // El resto de la app trabaja con el teléfono: se sustituye el alias.
  return {type,known,current,value:lid && chat && chat!==lid ? JSON.parse(JSON.stringify(value).replaceAll(lid,chat)) as unknown : value};
}
