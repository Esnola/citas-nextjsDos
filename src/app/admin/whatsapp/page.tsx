import Link from "next/link";
import { z } from "zod";
import { db } from "@/server/db";
import { requireAdmin } from "@/server/identity/guards";

export const metadata={title:"Actividad de WhatsApp",description:"Actividad de WhatsApp"};
export const dynamic="force-dynamic";

const estados:Record<number,string>={[-1]:"Error",0:"Pendiente",1:"Enviado",2:"Entregado",3:"Leído",4:"Reproducido"};
const row=z.object({id:z.string(),at:z.date(),from_me:z.boolean().nullable(),chat:z.string().nullable(),
  name:z.string().nullable(),text:z.string().nullable(),ack:z.number().nullable()});

export default async function Page() {
  await requireAdmin();
  const timeZone=z.string().parse((await db().query("SELECT timezone FROM app_settings WHERE id=1")).rows[0].timezone);
  // Una fila por mensaje: se juntan el mensaje y sus acuses de entrega.
  const rows=z.array(row).parse((await db().query(`SELECT m.*,
    (SELECT u.name FROM users u WHERE u.phone_e164='+'||split_part(m.chat,'@',1) AND m.chat LIKE '%@c.us' LIMIT 1) AS name
    FROM (SELECT COALESCE(result->>'messageId',event_id) AS id,min(created_at) AS at,
      bool_or((result->>'fromMe')::boolean) AS from_me,max(result->>'chat') AS chat,max(result->>'text') AS text,
      max(CASE WHEN jsonb_typeof(result->'ack')='number' THEN (result->>'ack')::int END) AS ack
      FROM integration_inbox WHERE source='wawp-log' GROUP BY 1 ORDER BY 2 DESC LIMIT 200) m
    ORDER BY m.at DESC`)).rows);
  const when=new Intl.DateTimeFormat("es-ES",{timeZone,dateStyle:"short",timeStyle:"medium"});
  const phone=(chat:string|null)=>chat?.endsWith("@c.us") ? "+"+chat.split("@")[0] : "Sin número";
  return <section className="min-w-0">
    <Link className="subtle-link" href="/admin">← Administración</Link>
    <p className="eyebrow">Registro propio</p>
    <h1>Actividad de WhatsApp</h1>
    <p className="intro">Los últimos 200 mensajes que Wawp nos ha comunicado. El texto solo se guarda para números que la app conoce.</p>
    <p><a className="subtle-link" href="/admin/whatsapp">Actualizar</a></p>
    {rows.length===0 ? <p role="status">Todavía no ha llegado ningún mensaje.</p> :
    <div style={{overflowX:"auto"}}><table>
      <thead><tr><th>Fecha y hora</th><th>Sentido</th><th>Contacto</th><th>Mensaje</th><th>Estado</th></tr></thead>
      <tbody>{rows.map(r=><tr key={r.id}>
        <td style={{whiteSpace:"nowrap"}}>{when.format(r.at)}</td>
        <td>{r.from_me===null?"—":r.from_me?"Enviado":"Recibido"}</td>
        <td>{r.name?<>{r.name}<br/></>:null}<small>{phone(r.chat)}</small></td>
        <td style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{r.text??"—"}</td>
        <td>{r.ack===null?"—":estados[r.ack]??"—"}</td>
      </tr>)}</tbody>
    </table></div>}
  </section>;
}
