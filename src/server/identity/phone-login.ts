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

// Marca de la fila cuando el código no se pudo enviar: solo entonces se admite el primer apellido.
const UNSENT = "sin-envio";

/** Sends a 6-digit code by WhatsApp to a registered patient phone. */
export async function requestPhoneCode(phone: string): Promise<"sent" | "ignored" | "wait" | "unavailable"> {
  const e = env();
  const pool = db();
  if (!(await pool.query("SELECT 1 FROM users WHERE phone_e164=$1 AND role='patient' AND active", [phone])).rowCount) return "ignored";
  const previous = (await pool.query("SELECT code_hash,expires_at,attempts FROM phone_login_codes WHERE phone_e164=$1", [phone])).rows[0];
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const r = await pool.query(
    `INSERT INTO phone_login_codes(phone_e164,code_hash,expires_at,attempts,sent_at) VALUES($1,$2,now()+interval '10 minutes',0,now())
     ON CONFLICT (phone_e164) DO UPDATE SET code_hash=$2,expires_at=now()+interval '10 minutes',attempts=0,sent_at=now()
     WHERE phone_login_codes.sent_at < now()-interval '60 seconds' RETURNING 1`, [phone, hash(phone, code)]);
  if (!r.rowCount) return "wait";
  if (await sendCode(phone, code)) return "sent";
  // Los fallos de apellido se conservan entre peticiones para que no se pueda probar sin límite.
  const attempts = previous?.code_hash === UNSENT && previous.expires_at > new Date() ? previous.attempts : 0;
  await pool.query("UPDATE phone_login_codes SET code_hash=$2,attempts=$3,sent_at=now()-interval '61 seconds' WHERE phone_e164=$1 AND code_hash=$4",
    [phone, UNSENT, attempts, hash(phone, code)]);
  return "unavailable";
}

async function sendCode(phone: string, code: string): Promise<boolean> {
  const e = env();
  if (!e.WAWP_INSTANCE_ID || !e.WAWP_ACCESS_TOKEN) return false;
  try {
    const response = await fetch("https://api.wawp.net/v2/send/text", {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(8000),
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ instance_id: e.WAWP_INSTANCE_ID, access_token: e.WAWP_ACCESS_TOKEN, chatId: phone.slice(1) + "@c.us",
        message: `Tu código para pedir cita es ${code}. Caduca en 10 minutos.` }),
    });
    await response.body?.cancel();
    return response.ok;
  } catch { return false; }
}

const words = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const particles = new Set(["de", "del", "la", "las", "los", "y", "i", "da", "do", "san", "santa"]);
// users.name es «Nombre y apellidos» en un solo campo: se busca el apellido después de la primera palabra.
function hasSurname(name: string, surname: string) {
  const wanted = words(surname);
  if (!wanted.some(w => !particles.has(w))) return false;
  return ` ${words(name).slice(1).join(" ")} `.includes(` ${wanted.join(" ")} `);
}

/** Plan B when the code could not be sent: phone + first surname. */
export async function verifySurname(phone: string, surname: string): Promise<{ token: string; expires: Date } | null> {
  const c = await db().connect();
  try {
    await c.query("BEGIN");
    const row = (await c.query("SELECT code_hash,expires_at,attempts FROM phone_login_codes WHERE phone_e164=$1 FOR UPDATE", [phone])).rows[0];
    if (!row || row.code_hash !== UNSENT || row.expires_at < new Date() || row.attempts >= 5) { await c.query("ROLLBACK"); return null; }
    const patients = (await c.query("SELECT id,name FROM users WHERE phone_e164=$1 AND role='patient' AND active ORDER BY id", [phone])).rows;
    const patient = patients.find(p => hasSurname(String(p.name ?? ""), surname));
    if (!patient) {
      await c.query("UPDATE phone_login_codes SET attempts=attempts+1 WHERE phone_e164=$1", [phone]);
      await c.query("COMMIT"); return null;
    }
    await c.query("DELETE FROM phone_login_codes WHERE phone_e164=$1", [phone]);
    const token = randomBytes(32).toString("base64url");
    const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    await c.query('INSERT INTO sessions("userId",expires,"sessionToken") VALUES($1,$2,$3)', [patient.id, expires, token]);
    await c.query("COMMIT");
    return { token, expires };
  } catch (error) { await c.query("ROLLBACK").catch(() => {}); throw error; } finally { c.release(); }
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
