import Link from "next/link";
import { notFound } from "next/navigation";
import { TripEditor } from "@/components/admin/trip-editor";
import { requireAdmin } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditTripPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ guardado?: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const { guardado } = await searchParams;
  if (!UUID.test(id)) notFound();
  const repo = await getRepository();
  const [trip, categories, destinations, providers, margin] = await Promise.all([repo.getTripById(id), repo.listCategories(), repo.listDestinations(), repo.listProviders(), repo.getMarginSettings()]);
  if (!trip) notFound();
  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Editar: {trip.name}</h1>
        <Link href={`/admin/precios?oferta=${trip.id}`} className="text-sm font-medium text-accent-700 underline">Historial de precios</Link>
        {trip.publication_status === "published" && <Link href={`/viajes/${trip.slug}`} className="text-sm font-medium text-accent-700 underline" target="_blank">Ver ficha pública</Link>}
      </div>
      {/* key forces a fresh editor state after saving */}
      <TripEditor key={trip.updated_at} trip={trip} categories={categories} destinations={destinations} providers={providers} margin={margin} savedNotice={guardado === "1"} />
    </div>
  );
}
