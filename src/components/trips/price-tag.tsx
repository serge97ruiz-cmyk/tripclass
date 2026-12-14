import type { PriceQuote } from "@/lib/pricing/pricing";
import { cn, formatEUR } from "@/lib/utils";

/**
 * Final price per person (provider cost + service margin, mandatory
 * supplements included). It comes from the provider's tariff and is always
 * subject to availability confirmation in the quote.
 */
export function PriceTag({ quote, size = "md", className }: { quote: PriceQuote; size?: "md" | "lg"; className?: string }) {
  if (quote.status === "consult") {
    return (
      <div className={className}>
        <p className={cn("font-bold text-navy-900", size === "lg" ? "text-2xl" : "text-lg")}>Consultar</p>
        <p className="max-w-40 text-xs leading-tight text-muted">{quote.reason}</p>
      </div>
    );
  }
  return (
    <div className={className}>
      <p className="text-xs text-muted">{quote.matchedContext ? "Precio final por persona" : "Desde · precio final por persona"}</p>
      <p className={cn("font-bold text-navy-900", size === "lg" ? "text-3xl" : "text-xl")}>
        {formatEUR(quote.pricePerPersonWithSupplements)}
        <span className="ml-1 text-sm font-medium text-muted">/persona</span>
      </p>
      <p className="text-xs leading-tight text-muted">
        {size === "lg" ? "Gastos obligatorios incluidos. Sujeto a confirmación de disponibilidad." : "Gastos obligatorios incluidos"}
      </p>
    </div>
  );
}
