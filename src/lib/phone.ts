import { parsePhoneNumberFromString } from "libphonenumber-js";

// Sin prefijo escrito, un teléfono es de España (+34). El prefijo se guarda, pero no se muestra.
export function showPhone(value: string | null | undefined) {
  return (value ?? "").replace(/^\+34/, "");
}
export function toE164(value: string) {
  return parsePhoneNumberFromString(value.trim(), "ES")?.number ?? value.trim();
}
// Los pacientes creados solo con teléfono tienen un correo interno que lleva el número con prefijo.
export function showEmail(value: string) {
  return value.endsWith("@telefono.local") ? "" : value;
}
