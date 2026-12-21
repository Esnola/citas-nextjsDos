import "server-only";
import { timingSafeEqual } from "node:crypto";
import { env } from "../env";
import { db } from "../db";
import { fail } from "./errors";
export function transportConfig(){
 const e=env();
 return {enabled:e.NOTIFICATIONS_ENABLED,testPhoneAllowlist:e.TEST_PHONE_ALLOWLIST,recipientSecret:e.RECIPIENT_HASH_SECRET,appUrl:e.AUTH_URL,
  wawp:{instanceId:e.WAWP_INSTANCE_ID,accessToken:e.WAWP_ACCESS_TOKEN,webhookSecret:e.WAWP_WEBHOOK_SECRET}};
}
export function cronAuth(req:Request){
 const secret=env().CRON_SECRET,received=req.headers.get("authorization")??"",expected="Bearer "+secret;
 if(!secret||received.length!==expected.length||!timingSafeEqual(Buffer.from(received),Buffer.from(expected)))fail("UNAUTHENTICATED",401);
}
export async function operationalHealth(){
 const [runs,queue]=await Promise.all([
  db().query("SELECT started_at,finished_at,status,counts,error_code FROM dispatcher_runs ORDER BY started_at DESC LIMIT 1"),
  db().query("SELECT count(*) FILTER(WHERE status='unknown')::int AS unknown,count(*) FILTER(WHERE status='sending' AND lease_expires_at<=clock_timestamp())::int AS expired_leases,count(*) FILTER(WHERE status IN ('pending','failed') AND terminal_at IS NULL AND scheduled_for<=clock_timestamp())::int AS due FROM notifications"),
 ]);
 return {status:"ok",dispatcher:runs.rows[0]??null,queue:queue.rows[0]};
}
