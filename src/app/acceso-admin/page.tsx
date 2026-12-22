import AdminLoginForm from "./form";
export const metadata={title:"Acceso administración",description:"Acceso administración"};
export const dynamic = "force-dynamic";
export default function Page(){
  return <section className="max-w-lg"><p className="text-sm font-semibold text-primary">Administración</p><h1 className="mt-3 text-3xl font-semibold tracking-tight">Acceso de administración</h1><AdminLoginForm/></section>;
}
