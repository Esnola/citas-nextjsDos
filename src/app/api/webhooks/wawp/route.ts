import { db } from "@/server/db";
import { handle,json } from "@/server/services/api";
import { authenticatedWawpBody,receiveWawp } from "@/server/services/wawp-webhook";
import { receiveReply } from "@/server/services/wawp-reply";
import { readWawp } from "@/server/services/wawp-read";
import { env } from "@/server/env";
import { wakeDispatcher } from "@/server/services/notification-wakeup";
export const runtime="nodejs";
export function POST(req:Request){return handle(async()=>{
  const value=await authenticatedWawpBody(req);
  const {type,known,current,value:withPhone}=await readWawp(db(),value); // Aviso de cualquier número.
  // Diagnóstico sin datos personales: qué aviso llega y de qué línea.
  console.log("wawp hook",type,current?"linea-actual":"otra-linea");
  // «1» confirma y «2» ofrece huecos para cambiarla. Funciona aunque la recepción general esté apagada.
  if((type==="message" || type==="message.any") && current){
    const answered=await receiveReply(db(),withPhone);
    if(answered){wakeDispatcher();return json(answered);} // Un cambio de cita deja su aviso en cola.
  }
  // Los acuses de cualquier línea actualizan la entrega. Los mensajes solo entran
  // en la app (y disparan respuestas o cambios de cita) si son de la línea actual
  // y la recepción está activada.
  const process=type==="message.ack" ? known :
    (type==="message" || type==="message.any") && known && current && env().WHATSAPP_INBOUND_ENABLED;
  const result=process ? await receiveWawp(db(),withPhone) : {ignored:true};
  wakeDispatcher(); // Enqueued ACK replies still pass outbox, consent and allowlist.
  return json(result);
});}
