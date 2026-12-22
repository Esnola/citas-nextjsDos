import Link from "next/link";
export const metadata={title:"Error de acceso",description:"Error de acceso"};
export default function Page(){return <section><h1 className="text-3xl font-semibold">No se ha podido acceder</h1><p className="mt-4 text-muted">El enlace puede haber caducado o ya haberse utilizado.</p><Link href="/acceso" className="mt-6 inline-block underline">Solicitar otro enlace</Link></section>;}
