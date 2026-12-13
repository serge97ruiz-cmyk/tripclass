import type { Metadata } from "next";
import { Suspense } from "react";
import { InquiryForm } from "@/components/forms/inquiry-form";
import { Skeleton } from "@/components/ui/misc";
import { getRepository } from "@/lib/data";
import type { RawSearchParams } from "@/lib/search/params";

export const metadata: Metadata = { title: "Solicitar presupuesto", description: "Solicita un presupuesto sin compromiso para el viaje de tu grupo." };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.slice(0, 500);

export default function QuotePage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  return (
    <div className="container-page max-w-3xl py-12">
      <h1 className="text-4xl font-extrabold">Solicitar presupuesto</h1>
      <p className="mb-8 mt-3 text-lg text-muted">Contadnos cómo es vuestro grupo y qué viaje buscáis. Os enviaremos una propuesta confirmada, sin compromiso.</p>
      <Suspense fallback={<Skeleton className="h-[600px]" />}>
        <QuoteForm searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function QuoteForm({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const sp = await searchParams;
  const slug = first(sp.viaje);
  const trip = slug ? await (await getRepository()).getPublishedTripBySlug(slug) : null;
  return (
    <InquiryForm
      source={trip ? "trip" : "quote"}
      tripId={trip?.id}
      tripName={trip?.name}
      defaults={{
        group_type: first(sp.group_type),
        participants: first(sp.participants),
        origin: first(sp.origin),
        budget: first(sp.budget_max) ?? first(sp.budget),
        comments: first(sp.comments),
      }}
    />
  );
}
