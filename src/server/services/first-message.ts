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

// Red de seguridad: si a un número sin ninguna entrega no le llega el aviso en 3 minutos,
// se vuelve a enviar una sola vez. Con el móvil apagado puede recibirlo repetido.
export async function resendUndeliveredFirst(pool:Pool){
  // Fuera de producción todo va al teléfono de pruebas y nunca constaría como entregado.
  if(env().APP_ENV!=="production")return;
  await pool.query(`INSERT INTO notifications(appointment_id,event_id,kind,channel,recipient,patient_id,template,template_version,
      payload,scheduled_for,dedupe_key,rendered_content)
    SELECT DISTINCT ON (n.recipient) n.appointment_id,n.event_id,n.kind,n.channel,n.recipient,n.patient_id,n.template,n.template_version,
      n.payload,clock_timestamp(),'reenvio:'||n.id,n.rendered_content
    FROM notifications n
    WHERE n.channel='whatsapp' AND n.kind IN ('confirmation','reschedule','cancellation') AND n.patient_id IS NOT NULL
      AND n.status='accepted' AND n.delivery_status IN ('untracked','pending') AND n.cancel_requested_at IS NULL
      AND n.accepted_at BETWEEN clock_timestamp()-interval '1 hour' AND clock_timestamp()-interval '3 minutes'
      AND NOT EXISTS(SELECT 1 FROM notifications o WHERE o.recipient=n.recipient
        AND (o.delivery_status IN ('delivered','read') OR o.dedupe_key LIKE 'reenvio:%'))
    ORDER BY n.recipient,n.accepted_at DESC
    ON CONFLICT(dedupe_key) DO NOTHING`);
}
