import type { Metadata } from "next";
import Link from "next/link";
import { STEPS } from "@/components/marketing/steps";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Cómo funciona", description: "Cómo TripClass encuentra el viaje organizado adecuado para vuestro grupo." };

const FAQ = [
  ["¿Los precios que veo son definitivos?", "No. Son precios orientativos calculados con las tarifas del catálogo según temporada y tamaño del grupo. El precio definitivo se confirma siempre en el presupuesto. Cuando no hay tarifa publicada mostramos «Consultar»."],
  ["¿Qué hace la inteligencia artificial?", "Solo interpreta vuestra descripción para convertirla en criterios de búsqueda (participantes, fechas, presupuesto…). Los viajes, precios y servicios salen siempre de nuestra base de datos: la IA no inventa ofertas."],
  ["¿Cómo se calcula el porcentaje de adecuación?", "Cada viaje se puntúa según destino, intereses, presupuesto, tipo y tamaño de grupo, duración, temporada y ciudad de salida. Solo cuentan los criterios que indicáis, y en cada tarjeta podéis ver el motivo de la puntuación."],
  ["¿Puedo reservar o pagar online?", "Todavía no. En esta versión podéis solicitar información y presupuesto sin compromiso; un coordinador os contactará."],
  ["¿Qué pasa si ningún viaje encaja?", "Os mostramos las alternativas más próximas indicando en qué se diferencian, y podéis pedirnos una propuesta a medida."],
];

export default function HowItWorksPage() {
  return (
    <div className="container-page py-12">
      <header className="max-w-3xl">
        <p className="text-sm font-semibold uppercase tracking-wider text-accent-600">Cómo funciona</p>
        <h1 className="mt-2 text-4xl font-extrabold">Buscar un viaje de grupo, sin perder semanas en correos</h1>
        <p className="mt-4 text-lg text-muted">TripClass combina un catálogo de viajes organizados con un buscador que entiende cómo es vuestro grupo.</p>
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
