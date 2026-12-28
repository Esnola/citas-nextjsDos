import "server-only";
import { after } from "next/server";
import { db } from "../db";
import { transportConfig } from "./notification-http";
import { dispatch,sweep } from "./notification-engine";
import { resendUndeliveredFirst } from "./first-message";
export function wakeDispatcher(){
 const config=transportConfig();
 if(!config.enabled&&!config.testPhoneAllowlist.length)return;
 // Called only after a successful service commit. Durable cron is the fallback;
 // failures here never roll back appointments or claim that delivery occurred.
 after(async()=>{try{await sweep(db());await dispatch(db(),config);}catch{/* Persisted outbox remains. No sensitive logs. */}});
}
// Sin esto, recordatorios y reintentos solo salían cuando alguien creaba o cambiaba una cita.
export function startDispatchLoop(){
 const config=transportConfig();
 if(process.env.NODE_ENV!=="production"||(!config.enabled&&!config.testPhoneAllowlist.length))return;
 let running=false;
 setInterval(async()=>{
  if(running)return;running=true;
  try{
   await resendUndeliveredFirst(db(),config.wawp);
   const due=await db().query(`SELECT 1 FROM notifications WHERE channel='whatsapp' AND (
    (status IN ('pending','failed') AND terminal_at IS NULL AND attempts<max_attempts AND scheduled_for<=clock_timestamp()
     AND (next_attempt_at IS NULL OR next_attempt_at<=clock_timestamp()))
    OR (status='sending' AND lease_expires_at<=clock_timestamp())) LIMIT 1`);
   if(due.rowCount){await sweep(db());await dispatch(db(),config);}
  }catch{/* La cola queda guardada; se reintenta en la siguiente vuelta. */}
  finally{running=false;}
 },60_000).unref();
}
