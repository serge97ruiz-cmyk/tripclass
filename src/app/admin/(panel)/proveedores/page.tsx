import Link from "next/link";
import { ProviderForm } from "@/components/admin/provider-forms";
import { Badge, Card } from "@/components/ui/misc";
import { requireAdmin } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { AGREEMENT_STATUSES, INTEGRATION_TYPES, PROVIDER_TYPES } from "@/lib/domain/constants";
import { connectionStatus } from "@/lib/providers/connectors";

export default async function AdminProviders() {
  await requireAdmin();
  const repo = await getRepository();
  const [providers, trips] = await Promise.all([repo.listProviders(), repo.listAllTrips()]);
  const count = (id: string) => trips.filter((t) => t.provider_id === id).length;
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Proveedores <span className="text-base font-normal text-muted">({providers.length})</span></h1>
        <p className="mt-1 max-w-3xl text-sm text-muted">
          Solo se trabaja con ofertas de proveedores con acuerdo comercial, feed o catálogo autorizado, o API oficial. No se usan técnicas de scraping.
          Las ofertas pueden cargarse a mano, importarse desde el feed JSON del proveedor o, cuando exista, sincronizarse por API.
        </p>
      </div>
      <div className="overflow-x-auto rounded-xl border border-border bg-white">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="bg-surface text-navy-900">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Proveedor</th>
              <th scope="col" className="px-4 py-3 font-semibold">Tipo</th>
              <th scope="col" className="px-4 py-3 font-semibold">Integración</th>
              <th scope="col" className="px-4 py-3 font-semibold">Acuerdo</th>
              <th scope="col" className="px-4 py-3 font-semibold">Ofertas</th>
              <th scope="col" className="px-4 py-3 font-semibold">Estado de conexión</th>
            </tr>
          </thead>
          <tbody>
            {providers.map((p) => {
              const status = connectionStatus(p);
              return (
                <tr key={p.id} className="border-t border-border align-top">
                  <td className="px-4 py-3">
                    <Link href={`/admin/proveedores/${p.id}`} className="font-semibold text-navy-900 hover:underline">{p.name}</Link>
                    <span className="mt-1 flex gap-1.5">
                      {p.is_demo && <Badge variant="demo">DEMO</Badge>}
                      {!p.active && <Badge variant="outline">Inactivo</Badge>}
                    </span>
                  </td>
                  <td className="px-4 py-3">{PROVIDER_TYPES[p.provider_type]}</td>
                  <td className="px-4 py-3">{INTEGRATION_TYPES[p.integration_type]}</td>
                  <td className="px-4 py-3"><Badge variant={p.agreement_status === "active" ? "success" : p.agreement_status === "pending" ? "warning" : "outline"}>{AGREEMENT_STATUSES[p.agreement_status]}</Badge></td>
                  <td className="px-4 py-3 tabular-nums">{count(p.id)}</td>
                  <td className="px-4 py-3 text-xs text-muted">{status.message}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Card className="p-5">
        <h2 className="mb-4 font-bold">Nuevo proveedor</h2>
        <ProviderForm />
      </Card>
    </div>
  );
}
