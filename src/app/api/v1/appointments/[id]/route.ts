import { db } from "@/server/db";
import { detail,savePatientNotes } from "@/server/services/scheduling";
import { handle,json,identity,origin,body,quota,limited } from "@/server/services/api";
export function GET(_req:Request,ctx:{params:Promise<{id:string}>}){return handle(async()=>{const actor=await identity();if(actor instanceof Response)return actor;return json(await detail(db(),actor,(await ctx.params).id));});}
export function PATCH(req:Request,ctx:{params:Promise<{id:string}>}){return handle(async()=>{
 origin(req);const actor=await identity();if(actor instanceof Response)return actor;
 if(!await quota(req,"appointment-notes",30,actor.id))return limited();
 return json(await savePatientNotes(db(),actor,(await ctx.params).id,await body(req)));
});}
