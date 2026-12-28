export async function saveNotes(id:string,notes:string){
 const r=await fetch(`/api/v1/appointments/${id}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({notes})});
 if(!r.ok)throw new Error((await r.json().catch(()=>null))?.error?.message??"No se han podido guardar las notas.");
}
