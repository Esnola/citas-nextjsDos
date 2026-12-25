import { createHmac } from "node:crypto";
import type { Pool } from "pg";
import { env } from "../env";
import { rescheduleUrl } from "./notifications";

const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
// Código corto de una cita concreta (cambia si la cita cambia). No se guarda: se recalcula.
export function appointmentCode(a:{id:string;version:number}){
  const h=createHmac("sha256",env().AUTH_SECRET).update(`appointment-code:v1:${a.id}|${a.version}`).digest();
  const s=Array.from(h.subarray(0,8),b=>alphabet[b%32]).join("");
  return s.slice(0,4)+"-"+s.slice(4);
}
export async function urlForCode(pool:Pool,input:string){
  const wanted=input.toUpperCase().replace(/[^A-Z0-9]/g,"");
  if(wanted.length!==8)return null;
  const hours=(await pool.query("SELECT cancellation_window_hours AS h FROM app_settings WHERE id=1")).rows[0].h as number;
  const rows=(await pool.query("SELECT id,version,starts_at FROM appointments WHERE status='confirmed' AND starts_at>clock_timestamp()")).rows as {id:string;version:number;starts_at:Date}[];
  const a=rows.find(x=>appointmentCode(x).replace("-","")===wanted);
  return a?rescheduleUrl(a,hours):null;
}
