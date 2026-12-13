import Link from "next/link";
import { Plus } from "lucide-react";
import { setTripStatusAction } from "@/app/admin/actions";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { requireAdmin } from "@/lib/auth/session";
import { getRepository, today } from "@/lib/data";
import { DATA_STATUSES, PUBLICATION_STATUSES, type PublicationStatus } from "@/lib/domain/constants";
import { lowestPrice } from "@/lib/pricing/pricing";
import { formatEUR } from "@/lib/utils";

const STATUS_VARIANT: Record<PublicationStatus, "success" | "warning" | "outline" | "default"> = {
  published: "success", draft: "default", unpublished: "warning", archived: "outline",
};

export default async function AdminTrips() {
  await requireAdmin();
  const repo = await getRepository();
  const [trips, date] = await Promise.all([repo.listAllTrips(), today()]);
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Viajes <span className="text-base font-normal text-muted">({trips.length})</span></h1>
        <Link href="/admin/viajes/nuevo" className={buttonVariants({ variant: "accent" })}><Plus aria-hidden />Nuevo viaje</Link>
      </div>
      <div className="overflow-x-auto rounded-xl border border-border bg-white">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="bg-surface text-navy-900">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Viaje</th>
              <th scope="col" className="px-4 py-3 font-semibold">Destino</th>
              <th scope="col" className="px-4 py-3 font-semibold">Días</th>
              <th scope="col" className="px-4 py-3 font-semibold">Desde</th>
              <th scope="col" className="px-4 py-3 font-semibold">Estado</th>
              <th scope="col" className="px-4 py-3 font-semibold"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {trips.map((t) => {
              const price = lowestPrice(t.pricing_rules, date);
              return (
                <tr key={t.id} className="border-t border-border">
                  <td className="px-4 py-3">
                    <Link href={`/admin/viajes/${t.id}`} className="font-semibold text-navy-900 hover:underline">{t.name}</Link>
                    <span className="block text-xs text-muted">/{t.slug} · {DATA_STATUSES[t.data_status]}</span>
                  </td>
                  <td className="px-4 py-3">{t.destination.city}</td>
                  <td className="px-4 py-3">{t.duration_days}</td>
                  <td className="px-4 py-3">{price !== null ? formatEUR(price) : <span className="text-muted">Consultar</span>}</td>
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
