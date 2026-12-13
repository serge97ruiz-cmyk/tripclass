import type { Metadata } from "next";
import { Alert } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Aviso legal" };

export default function LegalPage() {
  return (
    <div className="container-page max-w-3xl py-12">
      <h1 className="text-4xl font-extrabold">Aviso legal</h1>
      <Alert variant="warning" className="mt-6" title="Texto provisional">
        Pendiente de completar con los datos del titular (LSSI-CE) y las condiciones aplicables a viajes combinados antes de su comercialización.
      </Alert>
      <p className="mt-8 leading-relaxed text-navy-800">
        TripClass es, en esta versión, una plataforma de búsqueda y solicitud de presupuestos. No se realizan reservas ni pagos a través del sitio. Los viajes marcados como DEMO son datos de demostración y no constituyen una oferta comercial.
      </p>
    </div>
  );
}
