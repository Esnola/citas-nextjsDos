import { createHmac } from "node:crypto";
import type { Pool } from "pg";
import { env } from "../env";
import { rescheduleUrl } from "./notifications";

const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CODE_MINUTES=10;
const minute=()=>Math.floor(Date.now()/60000);
// Código corto de una cita concreta (cambia si la cita cambia) que caduca. No se guarda: se recalcula
// con su minuto de caducidad.
export function appointmentCode(a:{id:string;version:number},expires=minute()+CODE_MINUTES){
  const h=createHmac("sha256",env().AUTH_SECRET).update(`appointment-code:v2:${a.id}|${a.version}|${expires}`).digest();
  const s=Array.from(h.subarray(0,8),b=>alphabet[b%32]).join("");
  return s.slice(0,4)+"-"+s.slice(4);
}
export async function urlForCode(pool:Pool,input:string){
  const wanted=input.toUpperCase().replace(/[^A-Z0-9]/g,"");
  if(wanted.length!==8)return null;
  const hours=(await pool.query("SELECT cancellation_window_hours AS h FROM app_settings WHERE id=1")).rows[0].h as number;
  const rows=(await pool.query("SELECT id,version,starts_at FROM appointments WHERE status='confirmed' AND starts_at>clock_timestamp()")).rows as {id:string;version:number;starts_at:Date}[];
  // Solo valen los códigos que aún no han caducado.
  const alive=Array.from({length:CODE_MINUTES},(_,i)=>minute()+i+1);
  const a=rows.find(x=>alive.some(m=>appointmentCode(x,m).replace("-","")===wanted));
  return a?rescheduleUrl(a,hours):null;
}
