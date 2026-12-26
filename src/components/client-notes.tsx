"use client";
import { useState } from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
export function ClientNotes({initial,save}:{initial:string;save:(notes:string)=>Promise<void>}){
 const [notes,setNotes]=useState(initial),[pending,setPending]=useState(false),[message,setMessage]=useState("");
 return <form className="client-notes" onSubmit={async e=>{
  e.preventDefault();setPending(true);setMessage("");
  try{await save(notes);setMessage("Notas guardadas.");}
  catch(e){setMessage((e as Error).message);}
  setPending(false);
 }}>
  <label>Indicaciones para la clínica<textarea value={notes} maxLength={2000} rows={4} onChange={e=>{setNotes(e.target.value);setMessage("");}}/></label>
  <Button disabled={pending}><Save aria-hidden="true" size={18}/>{pending?"Guardando…":"Guardar notas"}</Button>
  <p role="status" className="form-message">{message}</p>
 </form>;
}
