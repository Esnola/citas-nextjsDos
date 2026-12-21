import "server-only";
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { parsePhoneNumberFromString } from "libphonenumber-js/max";
import { db } from "@/server/db";
import { env } from "@/server/env";

export function normalizePhone(value: unknown): string | null {
  const p = parsePhoneNumberFromString(String(value ?? "").trim(),"ES");
  return p?.isValid() ? p.number : null;
}
const hash = (phone: string, code: string) => createHmac("sha256", env().AUTH_SECRET).update(`${phone}:${code}`).digest("hex");

/** Sends a 6-digit code by WhatsApp if the phone is authorized. Never reveals whether it is. */
export async function requestPhoneCode(phone: string): Promise<"sent" | "ignored" | "wait" | "unavailable"> {
  const e = env();
  const pool = db();
  if (!(await pool.query("SELECT 1 FROM users WHERE phone_e164=$1 AND role='patient' AND active", [phone])).rowCount) return "ignored";
  if (!e.WAWP_INSTANCE_ID || !e.WAWP_ACCESS_TOKEN) return "unavailable";
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const r = await pool.query(
    `INSERT INTO phone_login_codes(phone_e164,code_hash,expires_at,attempts,sent_at) VALUES($1,$2,now()+interval '10 minutes',0,now())
     ON CONFLICT (phone_e164) DO UPDATE SET code_hash=$2,expires_at=now()+interval '10 minutes',attempts=0,sent_at=now()
     WHERE phone_login_codes.sent_at < now()-interval '60 seconds' RETURNING 1`, [phone, hash(phone, code)]);
  if (!r.rowCount) return "wait";
  try {
    const response = await fetch("https://api.wawp.net/v2/send/text", {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(8000),
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ instance_id: e.WAWP_INSTANCE_ID, access_token: e.WAWP_ACCESS_TOKEN, chatId: phone.slice(1) + "@c.us",
        message: `Tu código para pedir cita es ${code}. Caduca en 10 minutos.` }),
    });
    await response.body?.cancel();
    return response.ok ? "sent" : "unavailable";
  } catch { return "unavailable"; }
}

/** Verifies the code and creates a session. Returns the cookie value or null. */
export async function verifyPhoneCode(phone: string, code: string): Promise<{ token: string; expires: Date } | null> {
  const pool = db();
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const row = (await c.query("SELECT code_hash,expires_at,attempts FROM phone_login_codes WHERE phone_e164=$1 FOR UPDATE", [phone])).rows[0];
    if (!row || row.expires_at < new Date() || row.attempts >= 5) { await c.query("ROLLBACK"); return null; }
    const a = Buffer.from(hash(phone, code)), b = Buffer.from(row.code_hash);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      await c.query("UPDATE phone_login_codes SET attempts=attempts+1 WHERE phone_e164=$1", [phone]);
      await c.query("COMMIT"); return null;
    }
    if (!(await c.query("SELECT 1 FROM users WHERE phone_e164=$1 AND role='patient' AND active", [phone])).rowCount) { await c.query("ROLLBACK"); return null; }
    await c.query("DELETE FROM phone_login_codes WHERE phone_e164=$1", [phone]);
    let id = (await c.query("SELECT id FROM users WHERE phone_e164=$1 AND role='patient' AND active ORDER BY id LIMIT 1", [phone])).rows[0]?.id;
    if (id) await c.query('UPDATE users SET "emailVerified"=COALESCE("emailVerified",now()) WHERE id=$1', [id]);
    else id = (await c.query(`INSERT INTO users(email,phone_e164,role,"emailVerified") VALUES($1,$2,'patient',now())
      ON CONFLICT (email) DO UPDATE SET phone_e164=$2,active=true RETURNING id`, [`${phone.slice(1)}@telefono.local`, phone])).rows[0].id;
    const token = randomBytes(32).toString("base64url");
    const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    await c.query('INSERT INTO sessions("userId",expires,"sessionToken") VALUES($1,$2,$3)', [id, expires, token]);
    await c.query("COMMIT");
    return { token, expires };
  } catch (error) { await c.query("ROLLBACK").catch(() => {}); throw error; } finally { c.release(); }
}
export function sessionCookie(token: string, expires: Date) {
  const secure = new URL(env().AUTH_URL).protocol === "https:";
  return `${secure ? "__Secure-" : ""}authjs.session-token=${token}; Path=/; HttpOnly; SameSite=Lax; Expires=${expires.toUTCString()}${secure ? "; Secure" : ""}`;
}

/** Direct login (no code): only for an active registered patient phone. Returns null if not registered. */
export async function loginRegisteredPhone(phone: string): Promise<{ token: string; expires: Date } | null> {
  const pool = db();
  const id = (await pool.query("SELECT id FROM users WHERE phone_e164=$1 AND role='patient' AND active ORDER BY id LIMIT 1", [phone])).rows[0]?.id;
  if (!id) return null;
  await pool.query('UPDATE users SET "emailVerified"=COALESCE("emailVerified",now()) WHERE id=$1', [id]);
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await pool.query('INSERT INTO sessions("userId",expires,"sessionToken") VALUES($1,$2,$3)', [id, expires, token]);
  return { token, expires };
}
