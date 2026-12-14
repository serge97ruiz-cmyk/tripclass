import type { Metadata } from "next";
import Link from "next/link";
import { STEPS } from "@/components/marketing/steps";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Cómo funciona", description: "Cómo TripClass busca y compara ofertas de viajes para grupos de distintos proveedores." };

const FAQ = [
  ["¿De dónde salen las ofertas?", "De proveedores con los que existe un acuerdo comercial o un catálogo autorizado: agencias, mayoristas, operadores turísticos, alojamientos, transportistas y organizadores de actividades. No copiamos ofertas de webs de terceros. En esta versión de demostración, los proveedores y las ofertas son ficticios y están marcados como DEMO."],
  ["¿Qué precio veo?", "El precio final por persona: la tarifa del proveedor para el tamaño de vuestro grupo, con los gastos obligatorios incluidos y nuestro servicio de búsqueda y gestión. Los suplementos opcionales se muestran aparte. Cada oferta indica cuándo se consultó el precio."],
  ["¿Los precios son definitivos?", "Dependen de la disponibilidad del proveedor en el momento de reservar, por eso los confirmamos siempre en el presupuesto. Cuando no hay una tarifa vigente para vuestras fechas mostramos «Consultar» en lugar de inventar un precio."],
  ["¿Qué hace la inteligencia artificial?", "Solo interpreta vuestra descripción para convertirla en criterios de búsqueda (participantes, fechas, presupuesto…). Las ofertas, precios y servicios salen siempre de los datos de los proveedores: la IA no inventa ofertas, precios ni disponibilidad."],
  ["¿Cómo se calcula el porcentaje de adecuación?", "Cada oferta se puntúa según destino, fechas, presupuesto, tipo y tamaño de grupo, duración, alojamiento, transporte, régimen de comidas, actividades, intereses, disponibilidad y ciudad de salida. Los resultados se ordenan por adecuación, no solo por precio. Solo cuentan los criterios que indicáis, y en cada tarjeta podéis ver el motivo de la puntuación."],
  ["¿Puedo reservar o pagar online?", "Todavía no. En esta versión podéis solicitar información y presupuesto sin compromiso; un coordinador os contactará."],
  ["¿Qué pasa si ninguna oferta encaja?", "Os mostramos las alternativas más próximas indicando en qué se diferencian, y podéis pedirnos una propuesta a medida."],
];

export default function HowItWorksPage() {
  return (
    <div className="container-page py-12">
      <header className="max-w-3xl">
        <p className="text-sm font-semibold uppercase tracking-wider text-accent-600">Cómo funciona</p>
        <h1 className="mt-2 text-4xl font-extrabold">Buscar un viaje de grupo, sin perder semanas en correos</h1>
        <p className="mt-4 text-lg text-muted">TripClass reúne ofertas de viajes para grupos de distintos proveedores y las ordena con un buscador que entiende cómo es vuestro grupo.</p>
      </header>
      <ol className="mt-12 grid gap-6 md:grid-cols-2">
        {STEPS.map((s, i) => (
          <li key={s.title}>
            <Card className="h-full p-6">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-lg bg-navy-900 text-white"><s.icon className="size-5" aria-hidden /></span>
                <span className="text-sm font-bold text-navy-300">Paso {i + 1}</span>
              </div>
              <h2 className="mt-4 text-xl font-bold">{s.title}</h2>
              <p className="mt-2 text-muted">{s.text}</p>
            </Card>
          </li>
        ))}
      </ol>
      <section className="mt-16 max-w-3xl" aria-labelledby="faq">
        <h2 id="faq" className="text-2xl font-bold">Preguntas frecuentes</h2>
        <div className="mt-6 divide-y divide-border rounded-xl border border-border">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group p-5">
              <summary className="cursor-pointer font-semibold text-navy-900">{q}</summary>
              <p className="mt-2 leading-relaxed text-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>
      <div className="mt-12 flex flex-wrap gap-3">
        <Link href="/" className={buttonVariants({ variant: "accent", size: "lg" })}>Empezar a buscar</Link>
        <Link href="/solicitar-presupuesto" className={buttonVariants({ variant: "outline", size: "lg" })}>Solicitar presupuesto</Link>
      </div>
    </div>
  );
}
