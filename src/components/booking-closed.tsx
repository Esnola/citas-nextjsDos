import { CalendarOff,Clock } from "lucide-react";
/** Sustituye a toda la pantalla de reserva cuando las citas online están deshabilitadas. */
export default function BookingClosed(){
 return <section className="booking-closed" role="status">
  <div className="booking-closed-icon" aria-hidden="true"><CalendarOff size={52} strokeWidth={1.75}/></div>
  <h1>Las citas online no están disponibles</h1>
  <p>Ahora mismo no se pueden pedir citas por internet.</p>
  <p className="booking-closed-badge"><Clock size={18} aria-hidden="true"/>Vuelve a intentarlo más adelante o contacta con la clínica</p>
 </section>;
}
