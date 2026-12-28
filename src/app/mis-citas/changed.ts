// La pantalla que crea o cambia la cita deja aquí la fecha; «Mis citas» la muestra en un aviso.
export const noticeEvent="cita-aviso";
function remember(key:string,startsAt:string,timeZone?:string){
 try{sessionStorage.setItem(key,new Intl.DateTimeFormat("es-ES",{timeZone,dateStyle:"full",timeStyle:"short",hourCycle:"h23"}).format(new Date(startsAt)));}catch{}
 // Si «Mis citas» ya está abierta (ventana «Pedir nueva cita») no se vuelve a montar.
 window.dispatchEvent(new Event(noticeEvent));
}
export const rememberChange=(startsAt:string,timeZone?:string)=>remember("citaCambiada",startsAt,timeZone);
export const rememberNew=(startsAt:string,timeZone?:string)=>remember("citaCreada",startsAt,timeZone);
