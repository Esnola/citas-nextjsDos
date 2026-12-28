// La pantalla que cambia la cita deja aquí la nueva fecha; «Mis citas» la muestra en un aviso.
export function rememberChange(startsAt:string,timeZone?:string){
 try{sessionStorage.setItem("citaCambiada",new Intl.DateTimeFormat("es-ES",{timeZone,dateStyle:"full",timeStyle:"short",hourCycle:"h23"}).format(new Date(startsAt)));}catch{}
}
