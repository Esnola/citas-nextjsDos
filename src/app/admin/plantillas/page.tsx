import Link from "next/link";
import { requireAdmin } from "@/server/identity/guards";
import { TemplatesEditor } from "@/components/admin-messaging/templates-editor";
export const metadata={title:"Plantillas",description:"Plantillas"};

export const dynamic = "force-dynamic";

export default async function Page() {
  await requireAdmin();
  return <section className="min-w-0">
    <p className="eyebrow">Mensajes de la clínica</p>
    <h1>Plantillas de mensajes</h1>
    <p className="intro">Gestiona el catálogo y asigna plantillas a creación, modificación, cancelación y recordatorios por WhatsApp.</p>
    <TemplatesEditor/>
  </section>;
}
