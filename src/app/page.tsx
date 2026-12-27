import Image from "next/image";
import { db } from "@/server/db";
import { currentIdentity } from "@/server/identity/guards";
import { publicReadiness } from "@/server/services/scheduling";
import Appointments from "./mis-citas/page";
import PhoneLoginForm from "./login/phone-form";
import BookingClosed from "@/components/booking-closed";
import logo from "../../logo.png";
export const metadata={title:"Inicio",description:"Inicio"};
export const dynamic="force-dynamic";
export default async function Home({searchParams}:{searchParams:Promise<{cursor?:string;nueva?:string}>}){
 // Citas deshabilitadas: solo el aviso, con o sin sesión.
 let ready:{enabled:boolean;channels:("email"|"whatsapp")[];clinicTimezone:string}={enabled:false,channels:[],clinicTimezone:"Europe/Madrid"};
 try{ready=await publicReadiness(db());}catch{}
 if(!ready.enabled)return <BookingClosed/>;
 // Sin sesión: solo logo, saludo y petición del código.
 if(!(await currentIdentity()))return <section className="mx-auto max-w-lg text-center"><Image src={logo} alt="Eugenia González, clínica dental" priority unoptimized className="mx-auto h-auto w-full max-w-[306px]"/><h1>¡Hola!</h1><p>Para pedir o consultar tu cita, indica tu teléfono y te enviaremos un código por WhatsApp.</p><div className="text-left"><PhoneLoginForm returnTo="/"/></div></section>;
 // Con sesión: directamente sus citas; la nueva se pide desde un botón.
 return <Appointments searchParams={searchParams}/>;
}
