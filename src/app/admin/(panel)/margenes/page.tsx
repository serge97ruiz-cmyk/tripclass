import { MarginForm } from "@/components/admin/provider-forms";
import { Alert, Card } from "@/components/ui/misc";
import { requireAdmin } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { formatDateTime } from "@/lib/utils";

export default async function AdminMargins() {
  await requireAdmin();
  const margin = await (await getRepository()).getMarginSettings();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Márgenes</h1>
        <p className="mt-1 text-sm text-muted">
          Precio final = coste del proveedor + mín.(porcentaje × coste, máximo por persona). El margen se aplica al coste completo por persona
          (precio base + suplementos obligatorios por persona), de modo que el cliente nunca ve un precio incompleto.
        </p>
      </div>
      <Alert variant="info" title="Dato interno">
        El coste de origen y el margen solo son visibles en este panel. La web pública recibe únicamente el precio final.
      </Alert>
      <Card className="p-5">
        <MarginForm margin={margin} />
        <p className="mt-4 text-xs text-muted">
          Al guardar se recalculan todas las tarifas desde su coste y los cambios quedan en el historial de precios.
          {margin.updated_at ? ` Última modificación: ${formatDateTime(margin.updated_at)}.` : ""}
        </p>
      </Card>
    </div>
  );
}
