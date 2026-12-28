import { requireAdmin } from "@/server/identity/guards";
import { AdminPanel } from "@/components/admin-panel";
export const metadata={title:"Administración",description:"Administración"};
export default async function Page({searchParams}:{searchParams:Promise<{fecha?:string|string[]}>}){
 await requireAdmin();const {fecha}=await searchParams;
 return <AdminPanel initialDate={typeof fecha==="string"&&/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(fecha)?fecha:undefined}/>;
}
