import type { Metadata } from "next";
import { Alert } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Política de privacidad" };

export default function PrivacyPage() {
  return (
    <div className="container-page max-w-3xl py-12">
      <h1 className="text-4xl font-extrabold">Política de privacidad</h1>
      <Alert variant="warning" className="mt-6" title="Texto provisional">
        Este documento es una base de trabajo para el MVP y debe ser revisado y completado por un profesional antes de la puesta en producción (RGPD y LOPDGDD).
      </Alert>
      <div className="mt-8 space-y-6 leading-relaxed text-navy-800">
        <section><h2 className="mb-2 text-xl font-bold">Responsable</h2><p>[Razón social, NIF, domicilio y email de contacto del responsable del tratamiento — pendiente de completar].</p></section>
        <section><h2 className="mb-2 text-xl font-bold">Qué datos tratamos y para qué</h2><p>Solo los datos que nos facilitas en los formularios de solicitud o contacto (nombre, email, teléfono opcional, entidad y datos del viaje) con la finalidad de responder a tu solicitud y preparar un presupuesto.</p></section>
        <section><h2 className="mb-2 text-xl font-bold">Base jurídica</h2><p>Tu consentimiento y la aplicación de medidas precontractuales a petición tuya.</p></section>
        <section><h2 className="mb-2 text-xl font-bold">Conservación</h2><p>Durante el tiempo necesario para atender la solicitud y, en su caso, los plazos legales aplicables. [Plazo concreto pendiente de definir].</p></section>
        <section><h2 className="mb-2 text-xl font-bold">Tus derechos</h2><p>Puedes ejercer los derechos de acceso, rectificación, supresión, oposición, limitación y portabilidad escribiendo a [email pendiente], así como reclamar ante la Agencia Española de Protección de Datos.</p></section>
        <section><h2 className="mb-2 text-xl font-bold">Encargados del tratamiento</h2><p>Proveedores de alojamiento y base de datos (Vercel, Supabase) y, si se activa la búsqueda con IA, el proveedor de IA, al que solo se envía el texto de la búsqueda, nunca los datos de contacto de los formularios.</p></section>
      </div>
    </div>
  );
}
