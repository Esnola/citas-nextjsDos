import { z } from "zod";
import { db } from "@/server/db";
import { handle,json,origin,body,quota,limited } from "@/server/services/api";
import { urlForCode } from "@/server/services/appointment-code";
const input=z.strictObject({code:z.string().min(1).max(20)});
export function POST(req:Request){return handle(async()=>{
 origin(req);
 if(!await quota(req,"appointment-code",10))return limited();
 return json({url:await urlForCode(db(),input.parse(await body(req)).code)});
});}
