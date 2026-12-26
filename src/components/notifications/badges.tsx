import { deliveryLabels, outcomeLabels, statusLabels } from "./labels";

type Tone = "green" | "blue" | "violet" | "amber" | "orange" | "red" | "grey";
const statusTones: Record<string, Tone> = {
  pending: "amber", sending: "violet", accepted: "green", failed: "red", unknown: "orange", cancelled: "grey", skipped: "grey",
};
const deliveryTones: Record<string, Tone> = {
  untracked: "grey", pending: "amber", delivered: "green", read: "blue", bounced: "red", failed: "red", unknown: "orange",
};
const outcomeTones: Record<string, Tone> = {
  claimed: "violet", authorized: "blue", accepted: "green", rejected: "red", skipped: "grey", unknown: "orange",
};
function Badge({tone = "grey", children}: {tone?: Tone; children: React.ReactNode}) {
  return <span className="notification-badge" data-tone={tone}>{children}</span>;
}
export function StatusBadge({status}: {status: string}) {
  return <Badge tone={statusTones[status]}>{statusLabels[status] ?? status}</Badge>;
}
export function DeliveryBadge({status}: {status: string}) {
  return <Badge tone={deliveryTones[status]}>Entrega: {(deliveryLabels[status] ?? status).toLowerCase()}</Badge>;
}
export function OutcomeBadge({outcome}: {outcome: string}) {
  return <Badge tone={outcomeTones[outcome]}>{outcomeLabels[outcome] ?? outcome}</Badge>;
}
