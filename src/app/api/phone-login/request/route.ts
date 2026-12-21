import { origin, body, handle, json, quota, limited } from "@/server/services/api";
import { normalizePhone, requestPhoneCode } from "@/server/identity/phone-login";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function POST(req: Request) {
  return handle(async () => {
    origin(req);
    if (!(await quota(req, "phone-code", 5))) return limited();
    const phone = normalizePhone((await body(req)).phone);
    if (!phone) return Response.json({ error: { message: "Teléfono no válido. Incluye el prefijo, por ejemplo +34 612 345 678." } }, { status: 422 });
    const r = await requestPhoneCode(phone);
    if (r === "unavailable") return Response.json({ error: { message: "No se pudo enviar el código. Inténtalo más tarde." } }, { status: 503 });
    if (r === "wait") return Response.json({ error: { message: "Espera un minuto antes de pedir otro código." } }, { status: 429 });
    return json({ ok: true }); // same answer whether or not the phone is authorized
  });
}
