import Image from "next/image";
import Link from "next/link";
import { db } from "@/server/db";
import { currentIdentity } from "@/server/identity/guards";
import { publicReadiness } from "@/server/services/scheduling";
import BookingWizard from "./reservar/wizard";
import PhoneLoginForm from "./login/phone-form";
import BookingClosed from "@/components/booking-closed";
import logo from "../../logo.png";
export const metadata={title:"Inicio",description:"Inicio"};
export const dynamic="force-dynamic";
export default async function Home(){
 // Citas deshabilitadas: solo el aviso, con o sin sesión.
 let ready:{enabled:boolean;channels:("email"|"whatsapp")[];clinicTimezone:string}={enabled:false,channels:[],clinicTimezone:"Europe/Madrid"};
 try{ready=await publicReadiness(db());}catch{}
 if(!ready.enabled)return <BookingClosed/>;
 // Sin sesión: solo logo, saludo y petición del código.
 if(!(await currentIdentity()))return <section className="mx-auto max-w-lg text-center"><Image src={logo} alt="Eugenia González, clínica dental" priority unoptimized className="mx-auto h-auto w-full max-w-[306px]"/><h1>¡Hola!</h1><p>Para pedir o consultar tu cita, indica tu teléfono y te enviaremos un código por WhatsApp.</p><div className="text-left"><PhoneLoginForm returnTo="/"/></div></section>;
 return <div className="booking-layout"><section><p className="eyebrow">Tu próxima visita</p><h1>Elige cuándo<br/>te viene bien.</h1><p className="intro">Consulta los horarios y revisa tus datos antes de confirmar tu cita.</p><ol className="steps" aria-label="Proceso de reserva"><li><span>1</span> Día y hora</li><li><span>2</span> Tus datos y confirmación</li></ol><p className="muted">Los horarios pueden cambiar hasta que confirmes.</p><p><Link href="/mis-citas">Ver mis citas</Link></p><p><a href="/cambiar">Cambiar cita con un código</a></p></section><BookingWizard enabled={ready.enabled} channels={ready.channels} clinicTimezone={ready.clinicTimezone}/></div>;
}
