import Link from "next/link";
import { requireAdmin } from "@/server/identity/guards";
import { messageStates, StateIcon } from "@/components/notifications/badges";
import { NotificationHistoryList } from "@/components/notifications/history-list";
export const metadata={title:"Notificaciones",description:"Notificaciones"};

export const dynamic = "force-dynamic";
export default async function Page() {
  await requireAdmin();
  return <section className="min-w-0">
      <div className="admin-shell header_div">
    <Link className="subtle-link" href="/admin">← Administración</Link>
    <h2>Historial de notificaciones</h2>
      </div>
    <NotificationHistoryList>
      <p className="intro">Revisa pendientes, enviados, fallidos e intentos. El correo se muestra enmascarado.</p>
      <aside className="notice"><strong>Estados de cada mensaje</strong>
        <div className="mt-2 flex flex-wrap gap-2">{Object.entries(messageStates).map(([key, state]) => <StateIcon key={key} state={state}/>)}</div>
        <p className="mt-2">«Enviado» no significa entregado. «Sin confirmar» requiere revisión: puede haberse enviado.</p>
      </aside>
    </NotificationHistoryList>
  </section>;
}
