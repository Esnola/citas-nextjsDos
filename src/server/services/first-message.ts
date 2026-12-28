import "server-only";
import type { Pool } from "pg";
import { env } from "../env";
import type { WawpConfig } from "../integrations/wawp";

// El primer WhatsApp a un número nuevo puede quedarse en un solo tic (Wawp lo acepta
// y no llega al móvil; visto el 28/12/2026). Los siguientes sí llegan.

// Antes de escribir a un número al que nunca se le ha entregado nada, se consulta en
// WhatsApp para que la línea lo conozca. Si la consulta falla, se envía igualmente.
export async function prepareNewRecipient(pool:Pool,recipient:string,c:WawpConfig,fetcher:typeof fetch=fetch){
  if(env().NODE_ENV==="test")return;
  try{
    const known=await pool.query("SELECT 1 FROM notifications WHERE recipient=$1 AND delivery_status IN ('delivered','read') LIMIT 1",[recipient]);
    if(known.rowCount)return;
    const q=new URLSearchParams({instance_id:c.instanceId,access_token:c.accessToken,phone:recipient.slice(1)});
    const response=await fetcher(`https://api.wawp.net/v2/contacts/check-exists?${q}`,
      {redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5000)});
    await response.body?.cancel();
  }catch{/* Sin registrar: la URL lleva credenciales. */}
}

// Borra «para todos» un mensaje propio. Ante cualquier duda devuelve false.
async function deleteForEveryone(recipient:string,messageId:string,c:WawpConfig,fetcher:typeof fetch){
  try{
    const params={instance_id:c.instanceId,access_token:c.accessToken,chatId:recipient.slice(1)+"@c.us",messageId};
    const response=await fetcher(`https://api.wawp.net/v2/messages/delete?${new URLSearchParams(params)}`,
      {method:"DELETE",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000),
        headers:{"content-type":"application/json"},body:JSON.stringify(params)});
    const text=await response.text();
    if(!response.ok)return false;
    if(!text)return true;
    const data=JSON.parse(text) as {error?:unknown;success?:unknown;status?:unknown}|null;
    return !data?.error&&data?.success!==false&&data?.status!=="error";
  }catch{return false;/* Sin registrar: la URL lleva credenciales. */}
}

const deleteFailures=new Map<string,number>();

// Red de seguridad: si a un número sin ninguna entrega no le llega el aviso en 3 minutos,
// se borra y se vuelve a enviar una sola vez. Sin borrado confirmado no se reenvía,
// para que el cliente nunca reciba el texto dos veces.
export async function resendUndeliveredFirst(pool:Pool,c:WawpConfig|undefined,fetcher:typeof fetch=fetch){
  // Fuera de producción todo va al teléfono de pruebas y nunca constaría como entregado.
  if(env().APP_ENV!=="production"||!c)return;
  const stuck=await pool.query<{id:string;recipient:string;external_message_id:string}>(`
    SELECT DISTINCT ON (n.recipient) n.id,n.recipient,n.external_message_id
    FROM notifications n
    WHERE n.channel='whatsapp' AND n.kind IN ('confirmation','reschedule','cancellation') AND n.patient_id IS NOT NULL
      AND n.status='accepted' AND n.delivery_status IN ('untracked','pending') AND n.cancel_requested_at IS NULL
      AND n.external_message_id IS NOT NULL
      AND n.accepted_at BETWEEN clock_timestamp()-interval '1 hour' AND clock_timestamp()-interval '3 minutes'
      AND NOT EXISTS(SELECT 1 FROM notifications o WHERE o.recipient=n.recipient
        AND (o.delivery_status IN ('delivered','read') OR o.dedupe_key LIKE 'reenvio:%'))
    ORDER BY n.recipient,n.accepted_at DESC`);
  for(const n of stuck.rows){
    const failures=deleteFailures.get(n.id)??0;
    if(failures>=3)continue;
    if(!await deleteForEveryone(n.recipient,n.external_message_id,c,fetcher)){deleteFailures.set(n.id,failures+1);continue;}
    await pool.query(`INSERT INTO notifications(appointment_id,event_id,kind,channel,recipient,patient_id,template,template_version,
        payload,scheduled_for,dedupe_key,rendered_content)
      SELECT appointment_id,event_id,kind,channel,recipient,patient_id,template,template_version,
        payload,clock_timestamp(),'reenvio:'||id,rendered_content
      FROM notifications WHERE id=$1
      ON CONFLICT(dedupe_key) DO NOTHING`,[n.id]);
  }
}
