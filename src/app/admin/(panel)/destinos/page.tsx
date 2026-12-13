import { DeleteDestinationButton, DestinationForm } from "@/components/admin/destination-forms";
import { Card } from "@/components/ui/misc";
import { requireAdmin } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { REGIONS } from "@/lib/domain/constants";

export default async function AdminDestinations() {
  await requireAdmin();
  const repo = await getRepository();
  const [destinations, trips] = await Promise.all([repo.listDestinations(), repo.listAllTrips()]);
  const count = (id: string) => trips.filter((t) => t.destination_id === id).length;
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-2xl font-bold">Destinos <span className="text-base font-normal text-muted">({destinations.length})</span></h1>
      <Card className="p-5">
        <h2 className="mb-4 font-bold">Nuevo destino</h2>
        <DestinationForm />
      </Card>
      <ul className="space-y-3">
        {destinations.map((d) => (
          <li key={d.id}>
            <Card>
              <details>
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-4">
                  <span><span className="font-semibold text-navy-900">{d.city}</span> <span className="text-sm text-muted">· {d.country} · {REGIONS[d.region]} · {count(d.id)} viaje(s)</span></span>
                  <span className="text-sm text-accent-700">Editar</span>
                </summary>
                <div className="space-y-4 border-t border-border p-4">
                  <DestinationForm destination={d} />
                  {count(d.id) === 0 && <DeleteDestinationButton id={d.id} name={d.city} />}
                </div>
              </details>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
