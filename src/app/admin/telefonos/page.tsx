import { requireAdmin } from "@/server/identity/guards";
import PhonesEditor from "./editor";
export const dynamic = "force-dynamic";
export default async function Page() {
  await requireAdmin();
  return <section className="min-w-0">
    <p className="eyebrow">Acceso a reservas</p>
    <h1>Teléfonos autorizados</h1>
    <p className="intro">Solo estos teléfonos pueden pedir cita. Al reservar reciben un código por WhatsApp.</p>
    <PhonesEditor/>
  </section>;
}
