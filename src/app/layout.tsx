import type { Metadata } from "next";
import Link from "next/link";
import { currentIdentity } from "@/server/identity/guards";
import { db } from "@/server/db";
import "./globals.css";
export async function generateMetadata():Promise<Metadata>{
  let name="";
  try{name=((await db().query("SELECT clinic_name FROM app_settings WHERE id=1")).rows[0]?.clinic_name??"").trim();}catch{}
  const base=name||"Citas";
  return {title:{default:base,template:`${base} - %s`},description:"Consulta de horarios y gestión de citas."};
}
export default async function RootLayout({children}:Readonly<{children:React.ReactNode}>) {
  const identity=await currentIdentity();
  return <html lang="es-ES"><body><a href="#contenido" className="sr-only focus:not-sr-only">Saltar al contenido</a>
    {identity?.role==="admin"&&<header className="mx-auto flex max-w-6xl justify-end px-6 py-6"><nav aria-label="Navegación principal"><Link href="/admin" className="text-sm font-medium">Administración</Link></nav></header>}
    <main id="contenido" className={"mx-auto max-w-6xl px-6 "+(identity?.role==="admin"?"py-0":"pt-8 pb-0")}>{children}</main>
  </body></html>;
}
