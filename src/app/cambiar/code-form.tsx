"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
export default function CodeForm(){
 const [pending,setPending]=useState(false),[message,setMessage]=useState("");
 return <form className="booking-panel" onSubmit={async e=>{
  e.preventDefault();setPending(true);setMessage("");
  try{
   const code=String(new FormData(e.currentTarget).get("code")??"");
   const response=await fetch("/api/v1/appointment-code",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({code})});
   if(!response.ok)throw new Error();
   const {url}=await response.json() as {url:string|null};
   if(url){window.location.assign(url);return;}
   setMessage("Ese código no es válido o ha caducado. Responde «Cambiar» al WhatsApp para recibir otro.");
  }catch{setMessage("No se ha podido comprobar. Espera un minuto e inténtalo de nuevo.");}
  setPending(false);
 }}>
  <label>Código de tu cita<input name="code" required autoComplete="off" autoCapitalize="characters" maxLength={20}/></label>
  <Button disabled={pending}>{pending?"Comprobando…":"Cambiar mi cita"}</Button>
  <p role="alert" className="form-message">{message}</p>
 </form>;
}
