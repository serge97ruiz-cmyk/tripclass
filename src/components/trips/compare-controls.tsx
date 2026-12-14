"use client";

import Link from "next/link";
import { Check, GitCompareArrows, X } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MAX_COMPARE, useCompare, type CompareItem } from "./compare-store";

export function CompareToggle({ item, className }: { item: CompareItem; className?: string }) {
  const { has, toggle, full } = useCompare();
  const selected = has(item.id);
  const disabled = !selected && full;
  return (
    <button
      type="button"
      onClick={() => toggle(item)}
      disabled={disabled}
      aria-pressed={selected}
      title={disabled ? `Puedes comparar hasta ${MAX_COMPARE} viajes` : undefined}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer",
        selected ? "border-accent-500 bg-accent-50 text-accent-700" : "border-border bg-white text-navy-800 hover:bg-surface",
        className,
      )}
    >
      {selected ? <Check className="size-4" aria-hidden /> : <GitCompareArrows className="size-4" aria-hidden />}
      {selected ? "Comparando" : "Comparar"}
    </button>
  );
}

export function CompareBar() {
  const { items, remove, clear } = useCompare();
  if (!items.length) return null;
  const href = `/comparar?ids=${items.map((i) => i.id).join(",")}`;
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-white/95 shadow-[0_-4px_20px_rgba(11,37,69,0.08)] backdrop-blur" role="region" aria-label="Ofertas seleccionadas para comparar">
      <div className="container-page flex flex-wrap items-center gap-3 py-3">
        <p className="text-sm font-semibold text-navy-900">
          Comparar ({items.length}/{MAX_COMPARE})
        </p>
        <ul className="flex flex-1 flex-wrap gap-2">
          {items.map((i) => (
            <li key={i.id} className="flex items-center gap-1 rounded-full bg-surface py-1 pl-3 pr-1 text-sm text-navy-800">
              <span className="max-w-48 truncate">{i.name}</span>
              <button type="button" onClick={() => remove(i.id)} className="rounded-full p-1 hover:bg-white cursor-pointer" aria-label={`Quitar ${i.name} de la comparación`}>
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={clear} className={buttonVariants({ variant: "ghost", size: "sm" })}>Vaciar</button>
        <Link href={href} aria-disabled={items.length < 2} className={buttonVariants({ variant: "primary", size: "sm", className: items.length < 2 ? "pointer-events-none opacity-50" : "" })}>
          {items.length < 2 ? "Elige al menos 2" : "Comparar ahora"}
        </Link>
      </div>
    </div>
  );
}
