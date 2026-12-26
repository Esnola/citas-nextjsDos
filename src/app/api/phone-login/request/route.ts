import { origin, body, handle, quota, limited } from "@/server/services/api";
import { normalizePhone, requestPhoneCode } from "@/server/identity/phone-login";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function POST(req: Request) {
  return handle(async () => {
    origin(req);
    if (!(await quota(req, "phone-code", 10))) return limited();
    const phone = normalizePhone((await body(req)).phone);
    if (!phone) return Response.json({ error: { message: "Teléfono no válido." } }, { status: 422 });
    const r = await requestPhoneCode(phone);
    if (r === "ignored") return Response.json({ error: { message: "Este teléfono no está registrado. Contacta con la clínica." } }, { status: 403 });
    return Response.json({ step: r === "unavailable" ? "surname" : "code" });
  });
}
