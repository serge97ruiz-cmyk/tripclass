"use client";

import { useActionState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { deleteDestinationAction, saveDestinationAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea, fieldA11y } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/misc";
import { REGIONS, REGION_KEYS } from "@/lib/domain/constants";
import type { Destination } from "@/lib/domain/types";
import type { ActionState } from "@/lib/services/action-state";

const IDLE: ActionState = { status: "idle" };

export function DestinationForm({ destination }: { destination?: Destination }) {
  const [state, action, pending] = useActionState(saveDestinationAction, IDLE);
  const e = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  const p = destination?.id ?? "new";
  return (
    <form action={action} className="space-y-3">
      {state.status !== "idle" && <Alert variant={state.status === "success" ? "success" : "error"} title={state.message} />}
      {destination && <input type="hidden" name="id" value={destination.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field id={`${p}-city`} label="Ciudad / zona" required error={e.city}><Input {...fieldA11y(`${p}-city`, e.city)} name="city" defaultValue={destination?.city} /></Field>
        <Field id={`${p}-country`} label="País" required error={e.country}><Input {...fieldA11y(`${p}-country`, e.country)} name="country" defaultValue={destination?.country} /></Field>
        <Field id={`${p}-region`} label="Región" required>
          <Select id={`${p}-region`} name="region" defaultValue={destination?.region ?? "spain"}>{REGION_KEYS.map((k) => <option key={k} value={k}>{REGIONS[k]}</option>)}</Select>
        </Field>
        <Field id={`${p}-area`} label="Zona / comunidad" hint="Ej.: Andalucía. Se usa en la búsqueda"><Input id={`${p}-area`} name="area" maxLength={80} defaultValue={destination?.area ?? ""} /></Field>
        <Field id={`${p}-lat`} label="Latitud" error={e.latitude}><Input {...fieldA11y(`${p}-lat`, e.latitude)} name="latitude" type="number" step="any" defaultValue={destination?.latitude ?? ""} /></Field>
        <Field id={`${p}-lng`} label="Longitud" error={e.longitude}><Input {...fieldA11y(`${p}-lng`, e.longitude)} name="longitude" type="number" step="any" defaultValue={destination?.longitude ?? ""} /></Field>
      </div>
      <Field id={`${p}-desc`} label="Descripción"><Textarea id={`${p}-desc`} name="description" rows={2} defaultValue={destination?.description ?? ""} /></Field>
      <Field id={`${p}-img`} label="Imágenes (una URL https por línea)" error={Object.entries(e).find(([k]) => k.startsWith("images"))?.[1]}>
        <Textarea id={`${p}-img`} name="images" rows={2} defaultValue={destination?.images.join("\n")} />
      </Field>
      <Button type="submit" size="sm" disabled={pending}>{pending && <Loader2 className="animate-spin" aria-hidden />}{destination ? "Guardar cambios" : "Crear destino"}</Button>
    </form>
  );
}

export function DeleteDestinationButton({ id, name }: { id: string; name: string }) {
  const [state, action, pending] = useActionState(deleteDestinationAction, IDLE);
  return (
    <form action={action} onSubmit={(ev) => { if (!confirm(`¿Eliminar el destino ${name}?`)) ev.preventDefault(); }} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="ghost" size="sm" disabled={pending} aria-label={`Eliminar ${name}`}><Trash2 aria-hidden />Eliminar</Button>
      {state.status === "error" && <span role="alert" className="text-xs text-danger">{state.message}</span>}
    </form>
  );
}
