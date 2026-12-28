"use client";
import { useState } from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
export function NotesField({value,onChange}:{value:string;onChange:(notes:string)=>void}){
 return <div className="client-notes"><label><strong>Indicaciones personales</strong><textarea value={value} maxLength={2000} rows={4} onChange={e=>onChange(e.target.value)}/></label></div>;
}
export function ClientNotes({initial,save}:{initial:string;save:(notes:string)=>Promise<void>}){
 const [notes,setNotes]=useState(initial),[pending,setPending]=useState(false),[message,setMessage]=useState("");
 return <form onSubmit={async e=>{
  e.preventDefault();setPending(true);setMessage("");
  try{await save(notes);setMessage("Notas guardadas.");}
  catch(e){setMessage((e as Error).message);}
  setPending(false);
 }}>
  <NotesField value={notes} onChange={value=>{setNotes(value);setMessage("");}}/>
  <Button className="notes-button" disabled={pending}><Save aria-hidden="true" size={18}/>{pending?"Guardando…":"Guardar notas"}</Button>
  <p role="status" className="form-message">{message}</p>
 </form>;
}
