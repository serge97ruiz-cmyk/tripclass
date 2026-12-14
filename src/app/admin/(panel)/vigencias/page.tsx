import Link from "next/link";
import { Badge, Card } from "@/components/ui/misc";
import { requireAdmin } from "@/lib/auth/session";
import { getRepository, today } from "@/lib/data";
import { PRICING_SEASONS, PUBLICATION_STATUSES } from "@/lib/domain/constants";
import type { TripSummary } from "@/lib/domain/types";
import { formatDate } from "@/lib/utils";

const DAY = 86_400_000;
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/** Prices checked longer ago than this are flagged for a new check with the provider. */
const STALE_DAYS = 30;

export default async function AdminValidity() {
  await requireAdmin();
  const repo = await getRepository();
  const [trips, date] = await Promise.all([repo.listAllTrips(), today()]);
  const active = trips.filter((t) => t.publication_status !== "archived");
  const soon = addDays(date, 30);
  const staleBefore = addDays(date, -STALE_DAYS);

  type Row = { trip: TripSummary; detail: string };
  const expired: Row[] = [];
  const expiring: Row[] = [];
  for (const t of active) {
    for (const r of t.pricing_rules) {
      if (!r.validity_end) continue;
      const label = `${PRICING_SEASONS[r.season]} · ${r.participant_min}–${r.participant_max} pers. · hasta ${formatDate(r.validity_end)}`;
      if (r.validity_end < date) expired.push({ trip: t, detail: label });
      else if (r.validity_end <= soon) expiring.push({ trip: t, detail: label });
    }
  }
  const stale = active
    .filter((t) => t.source_type === "third_party" && (!t.price_checked_at || t.price_checked_at.slice(0, 10) < staleBefore))
    .map((t) => ({ trip: t, detail: t.price_checked_at ? `Consultado el ${formatDate(t.price_checked_at)}` : "Sin fecha de consulta" }));
  const noTariff = active.filter((t) => !t.pricing_rules.some((r) => !r.validity_end || r.validity_end >= date)).map((t) => ({ trip: t, detail: "Sin tarifa vigente: se muestra «Consultar»" }));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Vigencias</h1>
        <p className="mt-1 text-sm text-muted">Control de tarifas caducadas o a punto de caducar y de precios que conviene volver a consultar con el proveedor (más de {STALE_DAYS} días).</p>
      </div>
      <Block title="Tarifas caducadas" rows={expired} tone="danger" empty="No hay tarifas caducadas." />
      <Block title="Caducan en los próximos 30 días" rows={expiring} tone="warning" empty="Ninguna tarifa caduca en los próximos 30 días." />
      <Block title={`Precio consultado hace más de ${STALE_DAYS} días`} rows={stale} tone="warning" empty="Todos los precios están consultados recientemente." />
      <Block title="Ofertas sin tarifa vigente" rows={noTariff} tone="default" empty="Todas las ofertas tienen alguna tarifa vigente." />
    </div>
  );
}

function Block({ title, rows, tone, empty }: { title: string; rows: Array<{ trip: TripSummary; detail: string }>; tone: "danger" | "warning" | "default"; empty: string }) {
  return (
    <Card className="p-5">
      <h2 className="mb-3 flex items-center gap-2 font-bold">{title} <Badge variant={rows.length ? tone : "success"}>{rows.length}</Badge></h2>
      {rows.length ? (
        <ul className="divide-y divide-border text-sm">
          {rows.map((r, i) => (
            <li key={`${r.trip.id}-${i}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <Link href={`/admin/viajes/${r.trip.id}`} className="font-medium text-navy-900 hover:underline">{r.trip.name}</Link>
              <span className="flex items-center gap-2 text-xs text-muted">{r.detail}<Badge variant="outline">{PUBLICATION_STATUSES[r.trip.publication_status]}</Badge></span>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-muted">{empty}</p>}
    </Card>
  );
}
