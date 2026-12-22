import { requireAdmin } from "@/server/identity/guards";
import { AdminPanel } from "@/components/admin-panel";
export const metadata={title:"Configuración",description:"Configuración"};
export default async function Page(){await requireAdmin();return <AdminPanel section="settings"/>;}
