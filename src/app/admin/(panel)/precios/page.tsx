import Link from "next/link";
import { Badge } from "@/components/ui/misc";
import { requireAdmin } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { PRICE_HISTORY_REASONS, PRICING_SEASONS } from "@/lib/domain/constants";
import { formatDate, formatDateTime, formatEUR } from "@/lib/utils";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AdminPriceHistory({ searchParams }: { searchParams: Promise<{ oferta?: string }> }) {
  await requireAdmin();
  const { oferta } = await searchParams;
  const tripId = oferta && UUID.test(oferta) ? oferta : undefined;
  const repo = await getRepository();
  const history = await repo.listPriceHistory({ trip_id: tripId, limit: 300 });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Historial de precios</h1>
        <p className="mt-1 text-sm text-muted">
          Cada alta, cambio de coste, importación o cambio de margen queda registrado con el coste de origen, el margen aplicado y el precio final.
          {tripId && <> Filtrando por una oferta · <Link href="/admin/precios" className="underline">ver todo</Link></>}
        </p>
      </div>
      <div className="overflow-x-auto rounded-xl border border-border bg-white">
        <table className="w-full min-w-[960px] text-left text-sm">
          <thead className="bg-surface text-navy-900">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Fecha</th>
              <th scope="col" className="px-4 py-3 font-semibold">Oferta</th>
              <th scope="col" className="px-4 py-3 font-semibold">Tarifa</th>
              <th scope="col" className="px-4 py-3 font-semibold">Coste</th>
              <th scope="col" className="px-4 py-3 font-semibold">Margen</th>
              <th scope="col" className="px-4 py-3 font-semibold">Precio final</th>
              <th scope="col" className="px-4 py-3 font-semibold">Motivo</th>
              <th scope="col" className="px-4 py-3 font-semibold">Consulta proveedor</th>
            </tr>
          </thead>
          <tbody>
            {history.map((h) => (
              <tr key={h.id} className="border-t border-border">
                <td className="whitespace-nowrap px-4 py-2.5 text-muted">{formatDateTime(h.recorded_at)}</td>
                <td className="px-4 py-2.5"><Link href={`/admin/precios?oferta=${h.trip_id}`} className="font-medium text-navy-900 hover:underline">{h.trip_name ?? "Oferta"}</Link></td>
                <td className="px-4 py-2.5 text-xs">{PRICING_SEASONS[h.season]} · {h.participant_min}–{h.participant_max}</td>
                <td className="px-4 py-2.5 tabular-nums">{formatEUR(h.cost_per_person)}</td>
                <td className="px-4 py-2.5 text-xs text-muted">{h.margin_percent} % · máx. {formatEUR(h.margin_cap_per_person)}</td>
                <td className="px-4 py-2.5 font-semibold tabular-nums">{formatEUR(h.final_price_per_person)}</td>
                <td className="px-4 py-2.5"><Badge>{PRICE_HISTORY_REASONS[h.reason]}</Badge></td>
                <td className="px-4 py-2.5 text-xs text-muted">{h.price_checked_at ? formatDate(h.price_checked_at) : "—"}</td>
              </tr>
            ))}
            {!history.length && <tr><td colSpan={8} className="px-4 py-8 text-center text-muted">Sin registros.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
