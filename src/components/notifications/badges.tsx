import { Ban, Check, CheckCheck, CircleAlert, CircleHelp, CircleMinus, Clock, type LucideIcon } from "lucide-react";
import { outcomeLabels } from "./labels";

type Tone = "green" | "blue" | "violet" | "amber" | "orange" | "red" | "grey";
const outcomeTones: Record<string, Tone> = {
  claimed: "violet", authorized: "blue", accepted: "green", rejected: "red", skipped: "grey", unknown: "orange",
};
function Badge({tone = "grey", children}: {tone?: Tone; children: React.ReactNode}) {
  return <span className="notification-badge" data-tone={tone}>{children}</span>;
}
type State = {label: string; tone: Tone; icon: LucideIcon};
// Mismos iconos que WhatsApp: reloj, un check (enviado), doble check gris (entregado) y doble check verde (leído).
export const messageStates = {
  pending: {label: "Pendiente", tone: "amber", icon: Clock},
  sending: {label: "Enviando", tone: "grey", icon: Clock},
  sent: {label: "Enviado", tone: "grey", icon: Check},
  delivered: {label: "Entregado", tone: "grey", icon: CheckCheck},
  read: {label: "Leído", tone: "green", icon: CheckCheck},
  failed: {label: "Fallido", tone: "red", icon: CircleAlert},
  unknown: {label: "Sin confirmar", tone: "orange", icon: CircleHelp},
  cancelled: {label: "Cancelado", tone: "red", icon: Ban},
  skipped: {label: "Omitido", tone: "grey", icon: CircleMinus},
} satisfies Record<string, State>;

function messageState(status: string, delivery: string): State | undefined {
  if (delivery === "read") return messageStates.read;
  if (delivery === "delivered") return messageStates.delivered;
  if (delivery === "failed" || delivery === "bounced") return messageStates.failed;
  if (status === "accepted") return messageStates.sent;
  return (messageStates as Record<string, State>)[status];
}
export function StateIcon({state}: {state: State}) {
  const Icon = state.icon;
  return <Badge tone={state.tone}><Icon aria-hidden="true" size={16} strokeWidth={2.5}/>{state.label}</Badge>;
}
export function MessageStateBadge({status, delivery}: {status: string; delivery: string}) {
  const state = messageState(status, delivery);
  return state ? <StateIcon state={state}/> : <Badge>{status}</Badge>;
}
export function OutcomeBadge({outcome}: {outcome: string}) {
  return <Badge tone={outcomeTones[outcome]}>{outcomeLabels[outcome] ?? outcome}</Badge>;
}
