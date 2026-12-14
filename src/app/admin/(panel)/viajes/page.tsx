import Link from "next/link";
import { Plus } from "lucide-react";
import { setTripStatusAction } from "@/app/admin/actions";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { requireAdmin } from "@/lib/auth/session";
import { getRepository, today } from "@/lib/data";
import { AVAILABILITY_STATUSES, DATA_STATUSES, PUBLICATION_STATUSES, type PublicationStatus } from "@/lib/domain/constants";
import { AVAILABILITY_VARIANT } from "@/components/trips/offer-facts";
import type { PricingRule } from "@/lib/domain/types";
import { lowestPrice } from "@/lib/pricing/pricing";
import { formatDate, formatEUR } from "@/lib/utils";

/** Lowest current tariff: provider cost vs final price (both per person, package). */
function costRange(rules: PricingRule[], date: string): { cost: number; final: number } | null {
  const current = rules.filter((r) => (!r.validity_start || r.validity_start <= date) && (!r.validity_end || r.validity_end >= date));
  const withCost = current.filter((r) => r.cost);
  if (!withCost.length) return null;
  const cheapest = withCost.reduce((a, b) => (b.price_per_person < a.price_per_person ? b : a));
  const included = cheapest.cost!.cost_supplements.filter((s) => !s.optional && s.per === "person").reduce((sum, s) => sum + s.amount, 0);
  return { cost: cheapest.cost!.cost_per_person + included, final: cheapest.price_per_person };
}

function validityEnd(rules: PricingRule[]): string | null {
  const ends = rules.map((r) => r.validity_end).filter((x): x is string => !!x).sort();
  return ends.length ? ends[ends.length - 1] : null;
}

const STATUS_VARIANT: Record<PublicationStatus, "success" | "warning" | "outline" | "default"> = {
  published: "success", draft: "default", unpublished: "warning", archived: "outline",
};

export default async function AdminTrips() {
  await requireAdmin();
  const repo = await getRepository();
  const [trips, date, providers] = await Promise.all([repo.listAllTrips(), today(), repo.listProviders()]);
  const providerName = new Map(providers.map((p) => [p.id, p.name]));
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Ofertas <span className="text-base font-normal text-muted">({trips.length})</span></h1>
        <Link href="/admin/viajes/nuevo" className={buttonVariants({ variant: "accent" })}><Plus aria-hidden />Nueva oferta</Link>
      </div>
      <p className="mb-4 max-w-3xl text-sm text-muted">
        Tarifa vigente más baja de cada oferta. «Coste» es el precio de origen del proveedor (por persona, con los gastos obligatorios por persona); «Precio final» es lo que ve el cliente con el margen aplicado (los suplementos obligatorios por grupo van aparte). El coste nunca se muestra en la web pública.
      </p>
      <div className="overflow-x-auto rounded-xl border border-border bg-white">
        <table className="w-full min-w-[1100px] text-left text-sm">
          <thead className="bg-surface text-navy-900">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Oferta</th>
              <th scope="col" className="px-4 py-3 font-semibold">Proveedor</th>
              <th scope="col" className="px-4 py-3 font-semibold">Destino</th>
              <th scope="col" className="px-4 py-3 font-semibold">Coste desde</th>
              <th scope="col" className="px-4 py-3 font-semibold">Precio final desde</th>
              <th scope="col" className="px-4 py-3 font-semibold">Consultado</th>
              <th scope="col" className="px-4 py-3 font-semibold">Vigente hasta</th>
              <th scope="col" className="px-4 py-3 font-semibold">Disponibilidad</th>
              <th scope="col" className="px-4 py-3 font-semibold">Estado</th>
              <th scope="col" className="px-4 py-3 font-semibold"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {trips.map((t) => {
              const price = lowestPrice(t.pricing_rules, date);
              const range = costRange(t.pricing_rules, date);
              const end = validityEnd(t.pricing_rules);
              return (
                <tr key={t.id} className="border-t border-border">
                  <td className="px-4 py-3">
                    <Link href={`/admin/viajes/${t.id}`} className="font-semibold text-navy-900 hover:underline">{t.name}</Link>
                    <span className="block text-xs text-muted">/{t.slug} · {DATA_STATUSES[t.data_status]}</span>
                  </td>
                  <td className="px-4 py-3">{t.provider_id ? providerName.get(t.provider_id) ?? "—" : <span className="text-muted">Propio</span>}</td>
                  <td className="px-4 py-3">{t.destination.city} · {t.duration_days} d</td>
                  <td className="px-4 py-3">{range ? formatEUR(range.cost) : <span className="text-muted">—</span>}</td>
                  <td className="px-4 py-3 font-semibold">{range ? formatEUR(range.final) : price !== null ? formatEUR(price) : <span className="font-normal text-muted">Consultar</span>}</td>
                  <td className="px-4 py-3">{t.price_checked_at ? formatDate(t.price_checked_at) : <span className="text-muted">—</span>}</td>
                  <td className={`px-4 py-3 ${end && end < date ? "font-semibold text-danger" : ""}`}>{end ? formatDate(end) : <span className="text-muted">Sin fecha</span>}</td>
                  <td className="px-4 py-3"><Badge variant={AVAILABILITY_VARIANT[t.availability_status]}>{AVAILABILITY_STATUSES[t.availability_status]}{t.available_places !== null ? ` · ${t.available_places}` : ""}</Badge></td>
                  <td className="px-4 py-3"><Badge variant={STATUS_VARIANT[t.publication_status]}>{PUBLICATION_STATUSES[t.publication_status]}</Badge></td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      {t.publication_status === "published" ? (
                        <StatusButton id={t.id} name={t.name} status="unpublished" label="Despublicar" />
                      ) : t.publication_status !== "archived" ? (
                        <StatusButton id={t.id} name={t.name} status="published" label="Publicar" />
                      ) : (
                        <StatusButton id={t.id} name={t.name} status="draft" label="Restaurar" />
                      )}
                      {t.publication_status !== "archived" && <StatusButton id={t.id} name={t.name} status="archived" label="Archivar" />}
                      <Link href={`/admin/viajes/${t.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Editar</Link>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatusButton({ id, name, status, label }: { id: string; name: string; status: PublicationStatus; label: string }) {
  return (
    <form action={setTripStatusAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <button type="submit" className={buttonVariants({ variant: status === "published" ? "primary" : "ghost", size: "sm" })} aria-label={`${label}: ${name}`}>{label}</button>
    </form>
  );
}
