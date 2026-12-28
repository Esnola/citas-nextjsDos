"use client";
import { ClientNotes } from "@/components/client-notes";
import { saveNotes } from "./save-notes";
export default function Notes({id,initial}:{id:string;initial:string}){
 return <ClientNotes initial={initial} save={notes=>saveNotes(id,notes)}/>;
}
