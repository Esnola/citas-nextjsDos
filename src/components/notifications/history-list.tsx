"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { NotificationHistoryPage } from "@/server/services/notification-history";
import { MessageStateBadge } from "./badges";
import { dateLabel, errorLabel, kindLabels, offsetLabel, statusLabels } from "./labels";
// Medianoche en hora de Madrid para una fecha AAAA-MM-DD, con el desfase de ese día (invierno +01:00, verano +02:00).
function madridMidnight(day: string) {
  const hour = new Intl.DateTimeFormat("en-GB", {timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit", hour12: false});
  return [`${day}T00:00:00+01:00`, `${day}T00:00:00+02:00`].find(v => hour.format(new Date(v)) === "00:00") ?? `${day}T00:00:00+01:00`;
}

type Item = NotificationHistoryPage["items"][number];
function groupByAppointment(items: Item[]) {
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const key = item.appointmentId ?? item.id;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups].map(([key, list]) => ({
    key, items: list.sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor)),
  }));
}

function MessageRow({item, who}: {item: Item; who: string}) {
  const title = item.kind === "reminder" && item.offsetMinutes
    ? `${kindLabels.reminder} ${offsetLabel(item.offsetMinutes)}` : kindLabels[item.kind];
  return <li className="flex min-w-0 flex-col gap-1 border-t border-white/10 py-3">
    <div className="grid min-w-0 items-center gap-2 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.6fr)_auto]">
      <p className="font-semibold">{title}{item.channel !== "whatsapp" && ` · ${item.channel === "calendar" ? "Google Calendar" : "Correo"}`}</p>
      <p className="text-sm text-muted">{item.status === "accepted" && item.terminalAt ? `Enviado: ${dateLabel(item.terminalAt)}` : `Programado: ${dateLabel(item.scheduledFor)}`}</p>
      <div className="flex flex-wrap gap-2"><MessageStateBadge status={item.status} delivery={item.deliveryStatus}/></div>
      <Link className="inline-flex min-h-11 items-center text-primary underline underline-offset-4" href={`/admin/notificaciones/${item.id}`} aria-label={`Ver detalle de ${title}, ${who}`}>Detalle →</Link>
    </div>
    {item.lastErrorCode && <p className="break-words text-sm">{errorLabel(item.lastErrorCode)} · Intentos: {item.attempts} / {item.maxAttempts}</p>}
    {item.nextAttemptAt && <p className="text-sm text-muted">Próximo intento: {dateLabel(item.nextAttemptAt)}</p>}
    {item.status === "unknown" && <p className="font-semibold">Atención: pudo enviarse. Reintentar puede duplicarlo.</p>}
  </li>;
}

function AppointmentCard({items}: {items: Item[]}) {
  const [first] = items;
  const who = first.patientName ?? first.recipient;
  return <li className="booking-panel min-w-0">
    <h3 className="break-words text-lg font-semibold">{who}</h3>
    {first.appointmentStartsAt && <p>Cita: {dateLabel(first.appointmentStartsAt)}</p>}
    <p className="mb-2 break-all text-sm text-muted">Enviado a: {first.recipient}</p>
    <ul>{items.map(item => <MessageRow key={item.id} item={item} who={who}/>)}</ul>
  </li>;
}

function NeedsAttention({children}: {children?: React.ReactNode}) {
  const [page, setPage] = useState<NotificationHistoryPage | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/v1/admin/notifications?attention=true&limit=100", {cache: "no-store", signal: controller.signal})
      .then(async response => { if (!response.ok) throw new Error(); setPage(await response.json()); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);
  const count = page ? `${page.items.length}${page.nextCursor ? "+" : ""}` : "";
  const summary = failed ? "no se pudieron comprobar los avisos" : !page ? "comprobando avisos…"
    : page.items.length ? `${count} requieren tu atención` : "nada requiere tu atención";
  return <>
    <details className="booking-panel">
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-primary">Información · {summary}</summary>
      <div className="flex min-w-0 flex-col gap-4">
        {children}
        {page && !page.items.length && <p className="notice">Ningún aviso requiere tu atención.</p>}
      </div>
    </details>
    {failed && <p role="alert" className="notice">No se pudo comprobar si hay avisos que requieran tu atención. Recarga la página.</p>}
    {page && page.items.length > 0 && <section aria-labelledby="attention-title" className="min-w-0">
      <h2 id="attention-title">Requieren tu atención ({count})</h2>
      <p className="text-sm text-muted">Sin confirmar o fallidos, de citas que aún no han pasado.</p>
      <ol className="mt-4 flex min-w-0 flex-col gap-4">{groupByAppointment(page.items).map(group => <AppointmentCard key={group.key} items={group.items}/>)}</ol>
    </section>}
  </>;
}

export function NotificationHistoryList({children}: {children?: React.ReactNode}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState<NotificationHistoryPage | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setBusy(true); setError("");
      try {
        const response = await fetch(`/api/v1/admin/notifications?group=appointment&${query}`, {cache: "no-store", signal: controller.signal});
        if (!response.ok) {
          setPage(null);
          setError(response.status === 401 ? "Tu sesión ha caducado. Vuelve a iniciar sesión."
            : response.status === 403 ? "No tienes permisos de administración."
            : response.status === 422 ? "Revisa los filtros y vuelve a aplicarlos." : "No se pudo cargar el historial. Inténtalo de nuevo.");
          return;
        }
        setPage(await response.json());
      } catch {
        if (!controller.signal.aborted) { setPage(null); setError("No se pudo conectar. Inténtalo de nuevo."); }
      } finally { if (!controller.signal.aborted) setBusy(false); }
    }
    void load();
    return () => controller.abort();
  }, [query, reload]);
  function apply(form: HTMLFormElement) {
    const params = new URLSearchParams();
    for (const [key, raw] of new FormData(form)) {
      const value = String(raw).trim();
      // Se filtra al cambiar: ignora fechas a medio escribir (año incompleto) e ID de cita incompleto.
      if (!value || ((key === "from" || key === "to") && value < "2000") || (key === "appointmentId" && value.length !== 36)) continue;
      params.set(key, key === "from" || key === "to" ? madridMidnight(value) : value);
    }
    setQuery(params.toString());
  }
  function next(cursor: string) {
    const params = new URLSearchParams(query);
    params.set("cursor", cursor); setQuery(params.toString());
  }
  return <div className="flex min-w-0 flex-col gap-6">
    <NeedsAttention>{children}</NeedsAttention>
    <form className="booking-panel filter-panel" onChange={e => apply(e.currentTarget)} onSubmit={e => { e.preventDefault(); apply(e.currentTarget); }}>
      <h2>Filtrar historial</h2>
      <div className="grid gap-4 md:grid-cols-3">
        <label>Estado<select name="status" defaultValue="">
          <option value="">Todos los estados</option>
          {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Canal<select name="channel" defaultValue=""><option value="">Todos los canales</option><option value="whatsapp">WhatsApp</option><option value="calendar">Google Calendar</option></select></label>
        <label>Tipo<select name="kind" defaultValue=""><option value="">Todos los tipos</option>
          {Object.entries(kindLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
      </div>
      <details className="mt-4">
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-primary">Más filtros: fechas e ID de cita</summary>
        <div className="grid gap-4 md:grid-cols-3">
          <label>Creado desde<input name="from" type="date"/></label>
          <label>Creado antes de<input name="to" type="date"/></label>
          <label>ID de cita<input name="appointmentId" placeholder="UUID de la cita" maxLength={36}/></label>
        </div>
      </details>
      <div className="actions">
        <Button variant="secondary" type="reset" disabled={busy} onClick={() => {setQuery(""); setReload(v => v + 1);}}>Limpiar filtros</Button>
      </div>
    </form>
    <div aria-live="polite" role="status">{busy ? "Cargando historial…" : page ? `${groupByAppointment(page.items).length} citas en esta página (${page.items.length} avisos). Orden: más recientes primero.` : ""}</div>
    {error && <div role="alert" className="notice"><p>{error}</p><Button variant="secondary" onClick={() => setReload(v => v + 1)}>Volver a cargar</Button></div>}
    {!busy && page && <section aria-label="Resultados" className="min-w-0">
      {!page.items.length ? <div className="booking-panel"><h2>No hay avisos con estos filtros</h2><p>Prueba otro estado o amplía el intervalo de creación.</p></div> :
        <ol className="flex min-w-0 flex-col gap-4">
          {groupByAppointment(page.items).map(group => <AppointmentCard key={group.key} items={group.items}/>)}
        </ol>}
      <nav aria-label="Paginación del historial" className="actions">
        {new URLSearchParams(query).has("cursor") && <Button variant="secondary" onClick={() => { const params = new URLSearchParams(query); params.delete("cursor"); setQuery(params.toString()); }}>Primera página</Button>}
        {page.nextCursor && <Button onClick={() => next(page.nextCursor!)}>Siguiente página</Button>}
      </nav>
    </section>}
  </div>;
}
