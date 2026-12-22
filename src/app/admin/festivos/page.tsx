import { requireAdmin } from "@/server/identity/guards";
import { AdminPanel } from "@/components/admin-panel";
export const metadata={title:"Festivos",description:"Festivos"};
export default async function Page(){await requireAdmin();return <AdminPanel section="holidays"/>;}
