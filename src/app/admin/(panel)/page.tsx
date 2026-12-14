import Link from "next/link";
import { requireAdmin } from "@/lib/auth/session";
import { getRepository, today } from "@/lib/data";
import { Badge, Card } from "@/components/ui/misc";
import { INQUIRY_STATUSES, INQUIRY_STATUS_KEYS, PUBLICATION_STATUSES, PUBLICATION_STATUS_KEYS } from "@/lib/domain/constants";
import { formatDateTime, formatEUR } from "@/lib/utils";

export default async function AdminDashboard() {
  await requireAdmin();
  const repo = await getRepository();
  const [stats, recent, margin, providers] = await Promise.all([repo.getStats(await today()), repo.listInquiries(), repo.getMarginSettings(), repo.listProviders()]);
  const totalTrips = Object.values(stats.tripsByStatus).reduce((a, b) => a + b, 0);
  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold">Resumen</h1>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Ofertas publicadas" value={stats.tripsByStatus.published} sub={`${totalTrips} en total`} />
        <Stat label="Solicitudes nuevas" value={stats.inquiriesByStatus.new} sub="Pendientes de revisar" highlight={stats.inquiriesByStatus.new > 0} />
        <Stat label="Solicitudes (30 días)" value={stats.inquiriesLast30Days} />
        <Stat label="Proveedores con acuerdo" value={providers.filter((p) => p.active && p.agreement_status === "active").length} sub={`${providers.length} registrados`} />
      </div>
      <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <h2 className="font-bold">Margen vigente</h2>
          <p className="text-sm text-muted">{margin.margin_percent} % sobre el coste, con un máximo de {formatEUR(margin.margin_cap_per_person)} por persona.</p>
        </div>
        <div className="flex gap-4 text-sm">
          <Link href="/admin/margenes" className="font-medium text-accent-700 underline">Configurar</Link>
          <Link href="/admin/vigencias" className="font-medium text-accent-700 underline">Revisar vigencias</Link>
        </div>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-4 font-bold">Ofertas por estado</h2>
          <Bars items={PUBLICATION_STATUS_KEYS.map((k) => [PUBLICATION_STATUSES[k], stats.tripsByStatus[k]])} />
        </Card>
        <Card className="p-5">
          <h2 className="mb-4 font-bold">Solicitudes por estado</h2>
          <Bars items={INQUIRY_STATUS_KEYS.map((k) => [INQUIRY_STATUSES[k], stats.inquiriesByStatus[k]])} />
        </Card>
      </div>
      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-bold">Últimas solicitudes</h2>
          <Link href="/admin/solicitudes" className="text-sm font-medium text-accent-700 underline">Ver todas</Link>
        </div>
        {recent.length ? (
          <ul className="divide-y divide-border">
            {recent.slice(0, 5).map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <span><span className="font-medium text-navy-900">{i.contact_name}</span> <span className="text-muted">· {i.requested_trip?.name ?? "Presupuesto a medida"}</span></span>
                <span className="flex items-center gap-3"><Badge>{INQUIRY_STATUSES[i.status]}</Badge><span className="text-xs text-muted">{formatDateTime(i.created_at)}</span></span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">Aún no hay solicitudes.</p>}
      </Card>
    </div>
  );
}

function Stat({ label, value, sub, highlight }: { label: string; value: number; sub?: string; highlight?: boolean }) {
  return (
    <Card className={`p-5 ${highlight ? "border-accent-500" : ""}`}>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-3xl font-bold text-navy-900">{value}</p>
      {sub && <p className="text-xs text-muted">{sub}</p>}
    </Card>
  );
}

function Bars({ items }: { items: Array<[string, number]> }) {
  const max = Math.max(1, ...items.map(([, n]) => n));
  return (
    <ul className="space-y-2.5">
      {items.map(([label, n]) => (
        <li key={label} className="grid grid-cols-[130px_1fr_32px] items-center gap-3 text-sm">
          <span className="text-navy-800">{label}</span>
          <span className="h-2.5 rounded-full bg-surface"><span className="block h-full rounded-full bg-navy-700" style={{ width: `${(n / max) * 100}%` }} /></span>
          <span className="text-right font-semibold tabular-nums">{n}</span>
        </li>
      ))}
    </ul>
  );
}
