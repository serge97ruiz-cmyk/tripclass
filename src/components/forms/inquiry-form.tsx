"use client";

import Link from "next/link";
import { useActionState, useEffect, useId, useRef } from "react";
import { Loader2, Send } from "lucide-react";
import { submitInquiryAction } from "@/app/actions/inquiry";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea, fieldA11y } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/misc";
import { GROUP_TYPES, GROUP_TYPE_KEYS, SPANISH_CITIES, type InquirySource } from "@/lib/domain/constants";
import type { ActionState } from "@/lib/services/action-state";

export interface InquiryDefaults {
  group_type?: string;
  participants?: string | number;
  origin?: string;
  budget?: string | number;
  preferred_dates?: string;
  comments?: string;
}

const INITIAL: ActionState<{ id: string }> = { status: "idle" };

export function InquiryForm({
  source = "quote", tripId, tripName, defaults = {}, variant = "full",
}: {
  source?: InquirySource;
  tripId?: string;
  tripName?: string;
  defaults?: InquiryDefaults;
  variant?: "full" | "contact";
}) {
  const [state, action, pending] = useActionState(submitInquiryAction, INITIAL);
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const errors = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  const values: Record<string, string> = state.status === "error" ? (state.values ?? {}) : {};
  const v = (k: keyof InquiryDefaults | string) => values[k] ?? (defaults as Record<string, string | number | undefined>)[k]?.toString() ?? "";
  const f = (n: string) => `${id}-${n}`;

  useEffect(() => {
    if (state.status === "success") formRef.current?.reset();
  }, [state]);

  if (state.status === "success") {
    return (
      <Alert variant="success" title="Solicitud enviada">
        <p>{state.message}</p>
        <p className="mt-2">Mientras tanto, puedes <Link href="/viajes" className="font-semibold underline">seguir explorando viajes</Link>.</p>
      </Alert>
    );
  }

  return (
    <form ref={formRef} action={action} noValidate className="space-y-5" aria-describedby={state.status === "error" ? `${id}-status` : undefined}>
      {state.status === "error" && (
        <div id={`${id}-status`}><Alert variant="error" title={state.message} /></div>
      )}
      {tripName && (
        <p className="rounded-lg bg-surface px-4 py-3 text-sm text-navy-800">
          Oferta de interés: <span className="font-semibold">{tripName}</span>
        </p>
      )}
      <input type="hidden" name="source" value={source} />
      {tripId && <input type="hidden" name="requested_trip_id" value={tripId} />}
      {/* Honeypot: hidden from people, tempting for bots. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor={f("website")}>No rellenes este campo</label>
        <input id={f("website")} name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={f("name")} label="Nombre y apellidos" required error={errors.contact_name}>
          <Input {...fieldA11y(f("name"), errors.contact_name)} name="contact_name" required maxLength={120} autoComplete="name" defaultValue={v("contact_name")} />
        </Field>
        <Field id={f("email")} label="Email" required error={errors.email}>
          <Input {...fieldA11y(f("email"), errors.email)} name="email" type="email" required maxLength={160} autoComplete="email" defaultValue={v("email")} />
        </Field>
        <Field id={f("phone")} label="Teléfono" error={errors.phone} hint="Opcional, si prefieres que te llamemos">
          <Input {...fieldA11y(f("phone"), errors.phone, true)} name="phone" type="tel" maxLength={25} autoComplete="tel" defaultValue={v("phone")} />
        </Field>
        <Field id={f("org")} label="Centro, empresa o entidad" error={errors.organization}>
          <Input {...fieldA11y(f("org"), errors.organization)} name="organization" maxLength={160} autoComplete="organization" defaultValue={v("organization")} />
        </Field>

        {variant === "full" && (
          <>
            <Field id={f("group")} label="Tipo de grupo" error={errors.group_type}>
              <Select {...fieldA11y(f("group"), errors.group_type)} name="group_type" defaultValue={v("group_type")}>
                <option value="">Selecciona…</option>
                {GROUP_TYPE_KEYS.map((k) => <option key={k} value={k}>{GROUP_TYPES[k]}</option>)}
              </Select>
            </Field>
            <Field id={f("pax")} label="Número de participantes" error={errors.participants}>
              <Input {...fieldA11y(f("pax"), errors.participants)} name="participants" type="number" inputMode="numeric" min={1} max={2000} defaultValue={v("participants")} />
            </Field>
            <Field id={f("origin")} label="Ciudad de salida" error={errors.origin}>
              <Input {...fieldA11y(f("origin"), errors.origin)} name="origin" list={f("cities")} maxLength={80} defaultValue={v("origin")} />
              <datalist id={f("cities")}>{SPANISH_CITIES.map((c) => <option key={c} value={c} />)}</datalist>
            </Field>
            <Field id={f("budget")} label="Presupuesto por persona (€)" error={errors.budget}>
              <Input {...fieldA11y(f("budget"), errors.budget)} name="budget" type="number" inputMode="numeric" min={1} max={100000} defaultValue={v("budget")} />
            </Field>
            <Field id={f("dates")} label="Fechas preferidas" error={errors.preferred_dates} className="sm:col-span-2" hint="Ej.: segunda quincena de abril de 2027">
              <Input {...fieldA11y(f("dates"), errors.preferred_dates, true)} name="preferred_dates" maxLength={160} defaultValue={v("preferred_dates")} />
            </Field>
          </>
        )}
        <Field id={f("comments")} label={variant === "contact" ? "Mensaje" : "Comentarios y necesidades especiales"} error={errors.comments} className="sm:col-span-2">
          <Textarea {...fieldA11y(f("comments"), errors.comments)} name="comments" maxLength={2000} rows={4} defaultValue={v("comments")} />
        </Field>
      </div>

      <div className="space-y-1">
        <label className="flex items-start gap-2.5 text-sm text-navy-800">
          <Checkbox name="privacy_accepted" required className="mt-0.5" aria-invalid={errors.privacy_accepted ? true : undefined} aria-describedby={errors.privacy_accepted ? f("privacy-error") : undefined} />
          <span>
            He leído y acepto la <Link href="/privacidad" className="font-medium underline" target="_blank">política de privacidad</Link>. Usaremos tus datos solo para responder a esta solicitud.
          </span>
        </label>
        {errors.privacy_accepted && <p id={f("privacy-error")} role="alert" className="text-xs font-medium text-danger">{errors.privacy_accepted}</p>}
      </div>

      <Button type="submit" variant="accent" size="lg" disabled={pending} className="w-full sm:w-auto">
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
        {pending ? "Enviando…" : variant === "contact" ? "Enviar mensaje" : "Solicitar presupuesto"}
      </Button>
      <p className="text-xs text-muted">Solicitar información o presupuesto no implica ninguna reserva ni compromiso de pago.</p>
    </form>
  );
}
