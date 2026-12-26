"use client";
import { ClientNotes } from "@/components/client-notes";
export default function Notes({id,initial}:{id:string;initial:string}){
 return <ClientNotes initial={initial} save={async notes=>{
  const r=await fetch(`/api/v1/appointments/${id}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({notes})});
  if(!r.ok)throw new Error((await r.json().catch(()=>null))?.error?.message??"No se han podido guardar las notas.");
 }}/>;
}
