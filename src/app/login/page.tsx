import PhoneLoginForm from "./phone-form";
import BookingClosed from "@/components/booking-closed";
import { bookingOpen } from "@/server/services/booking-open";
export const metadata={title:"Iniciar sesión",description:"Iniciar sesión"};
export const dynamic="force-dynamic";
export default async function Login({searchParams}:{searchParams:Promise<{returnTo?:string}>}){
 if(!(await bookingOpen()))return <BookingClosed/>;
 const {returnTo}=await searchParams;
 const safe=returnTo==="/"||returnTo==="/reservar"||/^\/mis-citas(?:\/[a-f0-9-]+(?:\/reprogramar)?)?$/.test(returnTo??"")?returnTo:"/mis-citas";
 return <section className="mx-auto max-w-lg text-center"><p className="eyebrow">Tu espacio</p><h1>Accede con tu teléfono</h1>
  <p>Solo pueden pedir cita los pacientes registrados en la clínica.</p><p>Indica tu número de teléfono y te enviaremos un código por WhatsApp.</p><PhoneLoginForm returnTo={safe}/></section>;
}
