import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { NextRequest } from "next/server";
import { env } from "@/server/env";
import { db } from "@/server/db";
import { allowedOrigin } from "@/server/identity/policy";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const attempts = new Map<string,{n:number;t:number}>();
const sha = (v:string) => createHash("sha256").update(v).digest();
const fail = (status:number,message:string) => Response.json({error:{message}},{status});
export async function POST(request: NextRequest) {
  const e = env();
  if (!allowedOrigin(request,e.AUTH_URL)) return fail(403,"Origen no permitido.");
  if (!e.ADMIN_USER || !e.ADMIN_PASSWORD) return fail(503,"Falta ADMIN_USER / ADMIN_PASSWORD en .env.local.");
  const ip = e.TRUST_PROXY ? request.headers.get("x-real-ip") ?? "unknown" : "local";
  const now = Date.now(), a = attempts.get(ip);
  if (a && now - a.t < 15*60*1000 && a.n >= 10) return fail(429,"Demasiados intentos. Espera 15 minutos.");
  let body: {user?:unknown;password?:unknown};
  try { body = await request.json(); } catch { return fail(400,"Solicitud no válida."); }
  const user = String(body.user ?? ""), password = String(body.password ?? "");
  const ok = timingSafeEqual(sha(user),sha(e.ADMIN_USER)) && timingSafeEqual(sha(password),sha(e.ADMIN_PASSWORD));
  if (!ok) {
    attempts.set(ip,{n:(a && now - a.t < 15*60*1000 ? a.n : 0)+1,t:a && now - a.t < 15*60*1000 ? a.t : now});
    return fail(401,"Usuario o contraseña incorrectos.");
  }
  attempts.delete(ip);
  const email = (e.ADMIN_USER.includes("@") ? e.ADMIN_USER : `${e.ADMIN_USER}@admin.local`).trim().toLowerCase();
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(now + 30*24*60*60*1000);
  const c = await db().connect();
  try {
    await c.query("BEGIN");
    const u = await c.query(`INSERT INTO users(email,name,role,"emailVerified") VALUES($1,'Administración','admin',now())
      ON CONFLICT (email) DO UPDATE SET role='admin',"emailVerified"=COALESCE(users."emailVerified",now()),active=true,updated_at=now() RETURNING id`,[email]);
    await c.query('INSERT INTO sessions("userId",expires,"sessionToken") VALUES($1,$2,$3)',[u.rows[0].id,expires,token]);
    await c.query("COMMIT");
  } catch { await c.query("ROLLBACK"); return fail(503,"Acceso temporalmente no disponible."); } finally { c.release(); }
  const secure = new URL(e.AUTH_URL).protocol === "https:";
  const res = Response.json({ok:true});
  res.headers.append("Set-Cookie",`${secure?"__Secure-":""}authjs.session-token=${token}; Path=/; HttpOnly; SameSite=Lax; Expires=${expires.toUTCString()}${secure?"; Secure":""}`);
  return res;
}
