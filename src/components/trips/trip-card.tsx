import Link from "next/link";
import { CalendarDays, Check, CircleHelp, Clock, MapPin, Minus, Users, X } from "lucide-react";
import { Badge } from "@/components/ui/misc";
import { buttonVariants } from "@/components/ui/button";
import { INTERESTS } from "@/lib/domain/constants";
import type { CriterionStatus, ScoredTrip } from "@/lib/search/scoring";
import { cn } from "@/lib/utils";
import { CompareToggle } from "./compare-controls";
import { PriceTag } from "./price-tag";
import { TripImage } from "./trip-image";

const STATUS_ICON: Record<CriterionStatus, typeof Check> = { match: Check, partial: Minus, mismatch: X, unknown: CircleHelp };
const STATUS_COLOR: Record<CriterionStatus, string> = {
  match: "text-success",
  partial: "text-warning",
  mismatch: "text-danger",
  unknown: "text-muted",
};

export function ScoreBadge({ score }: { score: number }) {
  const tone = score >= 80 ? "bg-accent-500 text-white" : score >= 60 ? "bg-navy-800 text-white" : "bg-white text-navy-900 border border-border";
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold shadow-sm", tone)}>
      {score}% de adecuación
    </span>
  );
}

export function TripCard({ item, showExplanation = false, priority = false }: { item: ScoredTrip; showExplanation?: boolean; priority?: boolean }) {
  const { trip, quote, score, criteria, differences } = item;
  const interests = [trip.category.slug, ...trip.interests].slice(0, 3);
  const href = `/viajes/${trip.slug}`;
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-[var(--radius-card)] border border-border bg-white transition-shadow hover:shadow-[0_8px_30px_rgba(11,37,69,0.08)]">
      <div className="relative aspect-[16/10] overflow-hidden bg-navy-800">
        <TripImage
          src={trip.main_image}
          alt={`${trip.destination.city}, ${trip.destination.country}`}
          label={trip.destination.city}
          sizes="(min-width: 1280px) 400px, (min-width: 768px) 50vw, 100vw"
          priority={priority}
          className="transition-transform duration-500 group-hover:scale-[1.03]"
        />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {trip.data_status === "demo" && <Badge variant="demo" title="Datos de demostración: no es una oferta real">DEMO</Badge>}
          <Badge variant="solid" className="bg-navy-900/85">{trip.category.name}</Badge>
        </div>
        {score !== null && <div className="absolute right-3 top-3"><ScoreBadge score={score} /></div>}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <p className="flex items-center gap-1 text-sm text-muted">
            <MapPin className="size-3.5" aria-hidden />
            {trip.destination.city}, {trip.destination.country}
          </p>
          <h3 className="mt-1 text-lg font-bold leading-snug">
            <Link href={href} className="after:absolute after:inset-0 hover:text-navy-700">
              {trip.name}
            </Link>
          </h3>
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-navy-800">
          <li className="flex items-center gap-1.5"><Clock className="size-4 text-accent-600" aria-hidden />{trip.duration_days} días</li>
          <li className="flex items-center gap-1.5"><Users className="size-4 text-accent-600" aria-hidden />{trip.min_participants}–{trip.max_participants} pers.</li>
          {trip.seasons.length > 0 && trip.seasons.length < 4 && (
            <li className="flex items-center gap-1.5"><CalendarDays className="size-4 text-accent-600" aria-hidden />{trip.seasons.length} temporada{trip.seasons.length > 1 ? "s" : ""}</li>
          )}
        </ul>
        <p className="line-clamp-2 text-sm leading-relaxed text-muted">{trip.short_description}</p>
        <div className="flex flex-wrap gap-1.5">
          {interests.map((i) => <Badge key={i} variant="outline">{INTERESTS[i]}</Badge>)}
        </div>

        {showExplanation && criteria.length > 0 && (
          <details className="relative z-10 rounded-lg bg-surface px-3 py-2 text-sm">
            <summary className="cursor-pointer font-medium text-navy-900">
              ¿Por qué este viaje?{differences.length > 0 && <span className="font-normal text-muted"> · {differences.length} diferencia{differences.length > 1 ? "s" : ""}</span>}
            </summary>
            <ul className="mt-2 space-y-1.5">
              {criteria.map((c) => {
                const Icon = STATUS_ICON[c.status];
                return (
                  <li key={c.key} className="flex gap-2">
                    <Icon className={cn("mt-0.5 size-4 shrink-0", STATUS_COLOR[c.status])} aria-label={c.status} />
                    <span><span className="font-medium text-navy-900">{c.label}:</span> <span className="text-muted">{c.detail}</span></span>
                  </li>
                );
              })}
            </ul>
          </details>
        )}

        <div className="mt-auto flex items-end justify-between gap-3 border-t border-border pt-4">
          <PriceTag quote={quote} />
          <div className="relative z-10 flex gap-2">
            <CompareToggle item={{ id: trip.id, name: trip.name, slug: trip.slug }} />
            <Link href={href} className={buttonVariants({ variant: "primary", size: "sm", className: "h-9" })}>Ver viaje</Link>
          </div>
        </div>
      </div>
    </article>
  );
}

export function TripCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-border bg-white" aria-hidden>
      <div className="aspect-[16/10] animate-pulse bg-surface" />
      <div className="space-y-3 p-5">
        <div className="h-4 w-1/3 animate-pulse rounded bg-surface" />
        <div className="h-6 w-3/4 animate-pulse rounded bg-surface" />
        <div className="h-4 w-full animate-pulse rounded bg-surface" />
        <div className="h-4 w-2/3 animate-pulse rounded bg-surface" />
      </div>
    </div>
  );
}

export function TripGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Cargando viajes">
      {Array.from({ length: count }, (_, i) => <TripCardSkeleton key={i} />)}
    </div>
  );
}
