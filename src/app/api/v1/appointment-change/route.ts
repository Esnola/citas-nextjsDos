import { z } from "zod";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { currentIdentity } from "@/server/identity/guards";
import { readRescheduleCapability } from "@/server/services/reschedule-capability";
import { handle,json,origin,body,quota,limited } from "@/server/services/api";
import { rescheduleWithLink,saveNotesWithLink,rescheduleInput } from "@/server/services/scheduling";
import { wakeDispatcher } from "@/server/services/notification-wakeup";
const input=z.strictObject({token:z.string().min(1).max(400),change:rescheduleInput.optional(),notes:z.string().max(2000).optional()});
// POST even for preview: the bearer token must never appear in a server URL.
export function POST(req:Request){return handle(async()=>{
 origin(req);
 if(!await quota(req,"appointment-change-link",30))return limited();
 const value=input.parse(await body(req));
 if(value.notes!==undefined)return json(await saveNotesWithLink(db(),value.token,value.notes));
 const result=await rescheduleWithLink(db(),value.token,value.change);
 if(!value.change)return json(result);
 wakeDispatcher();
 // El enlace no da sesión: solo se indica si este navegador ya había entrado como ese paciente.
 const me=await currentIdentity();
 const signedIn=!!me&&!!(await db().query("SELECT 1 FROM appointments WHERE id=$1 AND patient_id=$2",[readRescheduleCapability(value.token,env().AUTH_SECRET).id,me.id])).rowCount;
 return json({...result,signedIn});
});}
