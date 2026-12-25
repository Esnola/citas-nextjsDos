import { db } from "@/server/db";
import { handle,json } from "@/server/services/api";
import { authenticatedWawpBody,receiveWawp } from "@/server/services/wawp-webhook";
import { logWawp } from "@/server/services/wawp-log";
import { env } from "@/server/env";
import { wakeDispatcher } from "@/server/services/notification-wakeup";
export const runtime="nodejs";
export function POST(req:Request){return handle(async()=>{
  const value=await authenticatedWawpBody(req);
  const {type,known,current,value:withPhone}=await logWawp(db(),value); // Primero se registra todo.
  // Los acuses de cualquier línea actualizan la entrega. Los mensajes solo entran
  // en la app (y disparan respuestas o cambios de cita) si son de la línea actual
  // y la recepción está activada.
  const process=type==="message.ack" ? known :
    (type==="message" || type==="message.any") && known && current && env().WHATSAPP_INBOUND_ENABLED;
  const result=process ? await receiveWawp(db(),withPhone) : {logged:true};
  wakeDispatcher(); // Enqueued ACK replies still pass outbox, consent and allowlist.
  return json(result);
});}
