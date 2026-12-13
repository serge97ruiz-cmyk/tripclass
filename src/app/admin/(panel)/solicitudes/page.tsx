import Link from "next/link";
import { InquiryStatusForm } from "@/components/admin/inquiry-status-form";
import { Badge, Card } from "@/components/ui/misc";
import { requireAdmin } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { GROUP_TYPES, INQUIRY_SOURCES, INQUIRY_STATUSES, INQUIRY_STATUS_KEYS, type InquiryStatus } from "@/lib/domain/constants";
import { cn, formatDateTime, formatEUR } from "@/lib/utils";

export default async function AdminInquiries({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  await requireAdmin();
  const { estado } = await searchParams;
  const status = (INQUIRY_STATUS_KEYS as readonly string[]).includes(estado ?? "") ? (estado as InquiryStatus) : undefined;
  const inquiries = await (await getRepository()).listInquiries({ status });
  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="mb-4 text-2xl font-bold">Solicitudes</h1>
      <nav aria-label="Filtrar por estado" className="mb-6 flex flex-wrap gap-2">
        {[undefined, ...INQUIRY_STATUS_KEYS].map((k) => (
          <Link key={k ?? "all"} href={k ? `/admin/solicitudes?estado=${k}` : "/admin/solicitudes"} aria-current={status === k ? "page" : undefined}
            className={cn("rounded-full border px-3 py-1 text-sm", status === k ? "border-navy-900 bg-navy-900 text-white" : "border-border bg-white text-navy-800 hover:bg-surface")}>
            {k ? INQUIRY_STATUSES[k] : "Todas"}
          </Link>
        ))}
      </nav>
      {inquiries.length === 0 ? <p className="text-muted">No hay solicitudes con este estado.</p> : (
        <ul className="space-y-4">
          {inquiries.map((i) => (
            <li key={i.id}>
              <Card className="grid gap-6 p-5 lg:grid-cols-[1fr_300px]">
                <div className="min-w-0 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-bold">{i.contact_name}</h2>
                    <Badge>{INQUIRY_STATUSES[i.status]}</Badge>
                    <Badge variant="outline">{INQUIRY_SOURCES[i.source]}</Badge>
                    <span className="text-xs text-muted">{formatDateTime(i.created_at)}</span>
                  </div>
                  <p className="text-sm"><a href={`mailto:${i.email}`} className="text-accent-700 underline">{i.email}</a>{i.phone && <> · {i.phone}</>}{i.organization && <> · {i.organization}</>}</p>
                  <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
                    <Item label="Viaje" value={i.requested_trip ? <Link href={`/viajes/${i.requested_trip.slug}`} className="underline">{i.requested_trip.name}</Link> : "A medida"} />
                    <Item label="Grupo" value={i.group_type ? GROUP_TYPES[i.group_type] : "—"} />
                    <Item label="Participantes" value={i.participants ?? "—"} />
                    <Item label="Salida" value={i.origin ?? "—"} />
                    <Item label="Presupuesto" value={i.budget ? `${formatEUR(i.budget)}/pers.` : "—"} />
                    <Item label="Fechas" value={i.preferred_dates ?? "—"} />
                  </dl>
                  {i.comments && <p className="whitespace-pre-line rounded-lg bg-surface p-3 text-sm text-navy-800">{i.comments}</p>}
                </div>
                <InquiryStatusForm id={i.id} status={i.status} notes={i.internal_notes} />
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Item({ label, value }: { label: string; value: React.ReactNode }) {
  return <div><dt className="text-xs text-muted">{label}</dt><dd className="font-medium text-navy-900">{value}</dd></div>;
}
