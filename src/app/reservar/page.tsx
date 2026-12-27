// Sus citas, con la ventana de nueva cita ya abierta.
import Home from "../page";
export const metadata={title:"Reservar cita",description:"Reservar cita"};
export const dynamic="force-dynamic";
export default function Reserve(){
 return Home({searchParams:Promise.resolve({nueva:"1"})});
}
