import "server-only";
import { z } from "zod";
import { renderedContentSchema } from "@/lib/message-templates";
import type { ResultInput } from "../services/notification-policy";

export type WawpConfig = {instanceId:string;accessToken:string;webhookSecret:string};
export function wawpConfigured(c:WawpConfig) {
  return !!c.instanceId.trim() && !!c.accessToken.trim() && c.webhookSecret.length>=48;
}
// Public contract: https://api.wawp.net/en/docs/v2/session/info
// Read identity only. Never persist profile/config, log bodies or put credentials in URLs.
export async function wawpOwnPhone(c:Pick<WawpConfig,"instanceId"|"accessToken">,fetcher:typeof fetch=fetch):Promise<string|null>{
  if(!c.instanceId.trim()||!c.accessToken.trim())return null;
  try{
    const response=await fetcher("https://api.wawp.net/v2/session/info",{
      method:"POST",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(3000),
      headers:{"content-type":"application/json","accept":"application/json"},
      body:JSON.stringify({instance_id:c.instanceId,access_token:c.accessToken}),
    });
    if(!response.ok){await response.body?.cancel();return null;}
    const reader=response.body?.getReader();if(!reader)return null;
    const parts:Uint8Array[]=[];let size=0;
    for(;;){
      const r=await reader.read();if(r.done)break;size+=r.value.length;
      if(size>32768){await reader.cancel();return null;}parts.push(r.value);
    }
    const parsed=z.object({status:z.literal("WORKING"),me:z.object({id:z.string().regex(/^[1-9]\d{7,14}@c\.us$/)})})
      .safeParse(JSON.parse(Buffer.concat(parts).toString("utf8")));
    return parsed.success?"+"+parsed.data.me.id.split("@")[0]:null;
  }catch{return null;} // No provider errors, tokens or identity in logs.
}
// El recordatorio va sin enlace (Wawp limita los mensajes con enlace): una encuesta hace de botón.
export const pollConfirm="Asistiré",pollChange="Quiero cambiarla";
const pollHeading:Record<string,string>={confirmation:"Cita confirmada",reschedule:"Cita cambiada",reminder:"Recordatorio de cita"};
function pollQuestion(kind:string,v:Record<string,unknown>){
  const heading=pollHeading[kind];
  if(!heading || !v.appointmentId || !v.dateLabel || !v.timeLabel)return null;
  return `${heading}: ${v.patientName}, el ${v.dateLabel} a las ${v.timeLabel} en ${v.clinicName}. ¿Vendrás?`.slice(0,255);
}
type Dispatch = {recipient:string;kind:string;rendered?:unknown;variables:Record<string,unknown>};
// Same native list contract as citaswawp and phase4b protocol.wawp. No fallback
// second send after an ambiguous list response.
export function wawpRequest(d:Dispatch,c:WawpConfig) {
  const rendered=d.rendered ? renderedContentSchema.parse(d.rendered) : undefined;
  if(!/^\+[1-9]\d{7,14}$/.test(d.recipient))throw new Error("INVALID_RECIPIENT");
  if(!rendered)throw new Error("RENDERED_CONTENT_REQUIRED");
  const question=pollQuestion(d.kind,d.variables);
  if(question)return {path:"/v2/send/poll",body:{
    instance_id:c.instanceId,access_token:c.accessToken,chatId:d.recipient.slice(1)+"@c.us",
    poll:{name:question,options:[pollConfirm,pollChange],multipleAnswers:false},
    message_type:d.kind==="reminder"?"notification":"transactional",respect_opt_out:true,
  },templateVersion:"poll-v1"};
  const message=rendered.message;
  if(message.length>999)throw new Error("TEMPLATE_TOO_LONG");
  const l=rendered?.list;
  if(l && (!rendered || !rendered.buttons.length || rendered.buttons.some(b=>!b.rowId)))throw new Error("INVALID_LIST_SNAPSHOT");
  return {path:l?"/v2/send/list":"/v2/send/text",body:{
    instance_id:c.instanceId,access_token:c.accessToken,chatId:d.recipient.slice(1)+"@c.us",
    message:l?{...(l.title?{title:l.title}:{}),description:l.description,footer:l.footer,button:l.button,
      sections:[{title:l.section,rows:rendered!.buttons.map(b=>({title:b.label,rowId:b.rowId,description:b.description}))}]}:message,
    ...(!l?{message_type:["confirmation","cancellation","reschedule"].includes(d.kind)?"transactional":"notification",respect_opt_out:true}:{}),
  },templateVersion:rendered?.templateVersion??"phase3-v1"};
}
const identity=z.object({fromMe:z.literal(true),remote:z.string(),id:z.string().regex(/^[\x21-\x7e]{1,256}$/),_serialized:z.string().regex(/^[\x21-\x7e]{1,256}$/)});
export function wawpResult(status:number,body:unknown,recipient:string):Pick<ResultInput,"outcome"|"externalMessageId"|"errorCode"> {
  const parsed=z.object({id:identity,to:z.string(),error:z.unknown().optional()}).safeParse(body);
  const chat=recipient.slice(1)+"@c.us";
  if(status===200 && parsed.success && !parsed.data.error && parsed.data.to===chat &&
    parsed.data.id.remote===chat && parsed.data.id._serialized===`true_${chat}_${parsed.data.id.id}`) {
    return {outcome:"accepted",externalMessageId:parsed.data.id._serialized};
  }
  // Real Wawp envelope: {id:"true_<chat>_<msgId>",_data:{...}} with no "to" field.
  const flat=z.object({id:z.string().regex(/^[\x21-\x7e]{1,256}$/),error:z.unknown().optional()}).safeParse(body);
  if(status===200 && flat.success && !flat.data.error && flat.data.id.startsWith(`true_${chat}_`) && flat.data.id.length>`true_${chat}_`.length)
    return {outcome:"accepted",externalMessageId:flat.data.id};
  // HTTP errors, unknown envelopes and timeouts do not establish no-effect.
  return {outcome:"unknown",errorCode:"wawp_unverified_response"};
}
// La respuesta de /v2/send/poll no lleva siempre el chat como la de texto: basta el id de un mensaje propio.
function pollResult(status:number,body:unknown):Pick<ResultInput,"outcome"|"externalMessageId"|"errorCode"> {
  const b=body as {id?:unknown;error?:unknown;key?:{id?:unknown}}|null;
  const id=typeof b?.id==="string"?b.id:(b?.id as {_serialized?:unknown}|undefined)?._serialized;
  if(status===200 && !b?.error && typeof id==="string" && /^true_[\x21-\x7e]{1,250}$/.test(id))return {outcome:"accepted",externalMessageId:id};
  console.warn("wawp poll response not recognised",status,Object.keys(b??{}).join(","));
  return {outcome:"unknown",errorCode:"wawp_unverified_response"};
}
export async function sendWawp(request:ReturnType<typeof wawpRequest>,recipient:string,fetcher:typeof fetch=fetch) {
  try {
    const response=await fetcher("https://api.wawp.net"+request.path,{method:"POST",redirect:"error",
      signal:AbortSignal.timeout(15000),headers:{"content-type":"application/json"},body:JSON.stringify(request.body)});
    const reader=response.body?.getReader();const parts:Uint8Array[]=[];let size=0;
    if(reader)for(;;){const r=await reader.read();if(r.done)break;size+=r.value.length;
      if(size>32768){await reader.cancel();return {outcome:"unknown" as const,errorCode:"wawp_response_too_large"};}parts.push(r.value);}
    const data:unknown=JSON.parse(Buffer.concat(parts).toString("utf8"));
    // Tope diario de mensajes con enlace (línea en calentamiento): Wawp rechaza sin enviar, se puede reintentar.
    if(response.status===429&&String((data as {code?:unknown}|null)?.code??"").includes("LINK"))
      return {outcome:"rejected" as const,noEffect:true,errorCode:"wawp_daily_link_cap",retryAfterSeconds:3600};
    return request.path==="/v2/send/poll"?pollResult(response.status,data):wawpResult(response.status,data,recipient);
  } catch {
    // Never log provider bodies, request URLs, credentials or patient data.
    return {outcome:"unknown" as const,errorCode:"wawp_transport_unknown"};
  }
}
