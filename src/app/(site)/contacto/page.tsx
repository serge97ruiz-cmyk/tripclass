import type { Metadata } from "next";
import { Clock, Mail, Phone } from "lucide-react";
import { InquiryForm } from "@/components/forms/inquiry-form";
import { Card } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Contacto", description: "Contacta con el equipo de TripClass." };

export default function ContactPage() {
  return (
    <div className="container-page grid gap-12 py-12 lg:grid-cols-[1fr_380px]">
      <div>
        <h1 className="text-4xl font-extrabold">Contacto</h1>
        <p className="mb-8 mt-3 max-w-2xl text-lg text-muted">¿Tenéis dudas sobre un viaje o sobre cómo funciona TripClass? Escribidnos.</p>
        <InquiryForm source="contact" variant="contact" />
      </div>
      <aside>
        <Card className="space-y-5 p-6">
          <h2 className="text-lg font-bold">Otras formas de contacto</h2>
          <p className="flex gap-3 text-sm"><Mail className="size-5 text-accent-600" aria-hidden /><span>Email<br /><span className="text-muted">Pendiente de configurar</span></span></p>
          <p className="flex gap-3 text-sm"><Phone className="size-5 text-accent-600" aria-hidden /><span>Teléfono<br /><span className="text-muted">Pendiente de configurar</span></span></p>
          <p className="flex gap-3 text-sm"><Clock className="size-5 text-accent-600" aria-hidden /><span>Respuesta<br /><span className="text-muted">En un máximo de 48 horas laborables</span></span></p>
        </Card>
      </aside>
    </div>
  );
}
