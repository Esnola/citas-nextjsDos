import { db } from "@/server/db";
import { handle, json, identity, origin, body } from "@/server/services/api";
import { normalizePhone } from "@/server/identity/phone-login";
export const dynamic = "force-dynamic";
const invalid = () => Response.json({ error: { code: "VALIDATION_ERROR", message: "Teléfono no válido. Usa el prefijo, por ejemplo +34 612 345 678." } }, { status: 422 });
export function GET() {
  return handle(async () => {
    const a = await identity("admin"); if (a instanceof Response) return a;
    return json({ phones: (await db().query("SELECT phone_e164 AS phone,label FROM allowed_phones ORDER BY created_at DESC LIMIT 1000")).rows });
  });
}
export function POST(req: Request) {
  return handle(async () => {
    origin(req); const a = await identity("admin"); if (a instanceof Response) return a;
    const b = await body(req); const phone = normalizePhone(b.phone); if (!phone) return invalid();
    await db().query("INSERT INTO allowed_phones(phone_e164,label) VALUES($1,$2) ON CONFLICT (phone_e164) DO UPDATE SET label=$2", [phone, String(b.label ?? "").slice(0, 100)]);
    return json({ ok: true });
  });
}
export function DELETE(req: Request) {
  return handle(async () => {
    origin(req); const a = await identity("admin"); if (a instanceof Response) return a;
    const phone = normalizePhone((await body(req)).phone); if (!phone) return invalid();
    await db().query("DELETE FROM allowed_phones WHERE phone_e164=$1", [phone]);
    return json({ ok: true });
  });
}
