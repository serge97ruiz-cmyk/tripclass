import type { PriceQuote } from "@/lib/pricing/pricing";
import { cn, formatEUR } from "@/lib/utils";

/**
 * Price display. Prices are always labelled as orientative: they come from
 * the catalog's pricing rules and must be confirmed in a quote.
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
      <p className="text-xs text-muted">{quote.matchedContext ? "Precio orientativo" : "Desde · orientativo"}</p>
      <p className={cn("font-bold text-navy-900", size === "lg" ? "text-3xl" : "text-xl")}>
        {formatEUR(quote.pricePerPersonWithSupplements)}
        <span className="ml-1 text-sm font-medium text-muted">/persona</span>
      </p>
      {size === "lg" && <p className="text-xs text-muted">Pendiente de confirmar en presupuesto</p>}
    </div>
  );
}
