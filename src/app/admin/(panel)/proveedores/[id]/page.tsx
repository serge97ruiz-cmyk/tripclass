import Link from "next/link";
import { notFound } from "next/navigation";
import { FeedImportForm, ProviderForm } from "@/components/admin/provider-forms";
import { Alert, Badge, Card } from "@/components/ui/misc";
import { requireAdmin } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { PUBLICATION_STATUSES } from "@/lib/domain/constants";
import { connectionStatus } from "@/lib/providers/connectors";
import { formatDate } from "@/lib/utils";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AdminProvider({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const repo = await getRepository();
  const [providers, trips] = await Promise.all([repo.listProviders(), repo.listAllTrips()]);
  const provider = providers.find((p) => p.id === id);
  if (!provider) notFound();
  const offers = trips.filter((t) => t.provider_id === id);
  const status = connectionStatus(provider);
  const canImport = provider.active && provider.agreement_status === "active";
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <Link href="/admin/proveedores" className="text-sm text-muted hover:underline">← Proveedores</Link>
        <h1 className="mt-1 flex flex-wrap items-center gap-2 text-2xl font-bold">{provider.name} {provider.is_demo && <Badge variant="demo">DEMO</Badge>}</h1>
        {provider.is_demo && <p className="mt-1 text-sm text-muted">Proveedor ficticio de demostración: no representa a ninguna empresa real.</p>}
      </div>
      <Alert variant={status.ready ? "info" : "warning"} title="Estado de la integración">{status.message}</Alert>
      <Card className="p-5">
        <h2 className="mb-4 font-bold">Datos del proveedor</h2>
        <ProviderForm provider={provider} />
      </Card>
      <Card className="p-5">
        <h2 className="mb-1 font-bold">Importar ofertas (feed autorizado)</h2>
        <p className="mb-4 text-sm text-muted">
          Importa el catálogo que el proveedor os envía en el formato <code>tripclass.offers.v1</code> (ver <code>docs/proveedores.md</code>).
          Los costes del feed son precios de origen: el precio final se calcula con el margen configurado.
        </p>
        {!canImport && <Alert variant="warning" className="mb-4" title="Importación no disponible">Hace falta un proveedor activo con acuerdo vigente.</Alert>}
        <FeedImportForm providerId={provider.id} disabled={!canImport} />
      </Card>
      <Card className="p-5">
        <h2 className="mb-4 font-bold">Ofertas de este proveedor ({offers.length})</h2>
        {offers.length ? (
          <ul className="divide-y divide-border text-sm">
            {offers.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <Link href={`/admin/viajes/${t.id}`} className="font-medium text-navy-900 hover:underline">{t.name}</Link>
                <span className="flex items-center gap-3 text-xs text-muted">
                  {t.external_ref && <code>{t.external_ref}</code>}
                  <span>Precio consultado: {t.price_checked_at ? formatDate(t.price_checked_at) : "—"}</span>
                  <Badge>{PUBLICATION_STATUSES[t.publication_status]}</Badge>
                </span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">Todavía no hay ofertas de este proveedor.</p>}
      </Card>
    </div>
  );
}
