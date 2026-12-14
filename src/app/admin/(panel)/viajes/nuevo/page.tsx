import { TripEditor } from "@/components/admin/trip-editor";
import { requireAdmin } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";

export default async function NewTripPage() {
  await requireAdmin();
  const repo = await getRepository();
  const [categories, destinations, providers, margin] = await Promise.all([repo.listCategories(), repo.listDestinations(), repo.listProviders(), repo.getMarginSettings()]);
  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-6 text-2xl font-bold">Nueva oferta</h1>
      <TripEditor trip={null} categories={categories} destinations={destinations} providers={providers} margin={margin} />
    </div>
  );
}
