import { origin, body, handle, quota, limited } from "@/server/services/api";
import { normalizePhone, verifyPhoneCode, verifySurname, sessionCookie } from "@/server/identity/phone-login";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function POST(req: Request) {
  return handle(async () => {
    origin(req);
    if (!(await quota(req, "phone-verify", 10))) return limited();
    const b = await body(req);
    const phone = normalizePhone(b.phone), code = String(b.code ?? "").trim(), surname = String(b.surname ?? "").trim().slice(0, 100);
    const s = !phone ? null : surname ? await verifySurname(phone, surname) : /^\d{6}$/.test(code) ? await verifyPhoneCode(phone, code) : null;
    if (!s) return Response.json({ error: { message: surname ? "No coincide. Contacta con la clínica." : "Código incorrecto o caducado." } }, { status: 401 });
    const res = Response.json({ ok: true });
    res.headers.append("Set-Cookie", sessionCookie(s.token, s.expires));
    return res;
  });
}
