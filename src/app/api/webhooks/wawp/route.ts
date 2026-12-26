import { db } from "@/server/db";
import { handle,json } from "@/server/services/api";
import { authenticatedWawpBody,receiveWawp } from "@/server/services/wawp-webhook";
import { receiveReply } from "@/server/services/wawp-reply";
import { readWawp } from "@/server/services/wawp-read";
import { env } from "@/server/env";
import { wakeDispatcher } from "@/server/services/notification-wakeup";
export const runtime="nodejs";
// Diagnóstico temporal de acuses: solo la forma de los identificadores, nunca teléfonos ni textos.
function ackShape(value:unknown){
  const event=value as {payload?:Record<string,unknown>;data?:Record<string,unknown>};
  const m=event?.payload??event?.data??{};
  const shape=(v:unknown)=>typeof v==="string"?v.replace(/\d{5,}(?![0-9A-F])/g,"N").replace(/[0-9A-F]{12,}/gi,"K").slice(0,80):typeof v;
  return JSON.stringify({id:shape(m.id),to:shape(m.to),from:shape(m.from),ack:typeof m.ack==="number"?m.ack:typeof m.ack,fromMe:m.fromMe});
}
export function POST(req:Request){return handle(async()=>{
  const value=await authenticatedWawpBody(req);
  const {type,known,current,value:withPhone}=await readWawp(db(),value); // Aviso de cualquier número.
  // Diagnóstico sin datos personales: qué aviso llega y de qué línea.
  console.log("wawp hook",type,current?"linea-actual":"otra-linea");
  // «1» confirma y «2» manda el enlace (o el código) para cambiarla. Funciona aunque la recepción general esté apagada.
  if((type==="message" || type==="message.any") && current){
    const answered=await receiveReply(db(),withPhone);
    if(answered)return json(answered);
  }
  // Los acuses de cualquier línea actualizan la entrega. Los mensajes solo entran
  // en la app (y disparan respuestas o cambios de cita) si son de la línea actual
  // y la recepción está activada.
  const process=type==="message.ack" ? known :
    (type==="message" || type==="message.any") && known && current && env().WHATSAPP_INBOUND_ENABLED;
  if(type==="message.ack") console.log("wawp ack",known?"conocido":"desconocido",ackShape(value));
  let result;
  try { result=process ? await receiveWawp(db(),withPhone) : {ignored:true}; }
  catch(error) {
    if(type==="message.ack") console.warn("wawp ack rechazado",(error as {code?:string}).code??(error as Error).name);
    throw error;
  }
  wakeDispatcher(); // Enqueued ACK replies still pass outbox, consent and allowlist.
  return json(result);
});}
