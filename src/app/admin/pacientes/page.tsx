import { requireAdmin } from "@/server/identity/guards";
import { AdminPanel } from "@/components/admin-panel";
export const metadata={title:"Pacientes",description:"Pacientes"};
export default async function Page(){await requireAdmin();return <AdminPanel section="patients"/>;}
