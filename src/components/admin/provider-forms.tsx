"use client";

import { useActionState, useState } from "react";
import { FileJson, Loader2 } from "lucide-react";
import { importFeedAction, saveProviderAction, updateMarginAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea, fieldA11y } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/misc";
import {
  AGREEMENT_STATUSES, AGREEMENT_STATUS_KEYS, INTEGRATION_TYPES, INTEGRATION_TYPE_KEYS, PROVIDER_TYPES, PROVIDER_TYPE_KEYS,
} from "@/lib/domain/constants";
import type { MarginSettings, Provider } from "@/lib/domain/types";
import { finalPrice } from "@/lib/pricing/margin";
import type { ActionState } from "@/lib/services/action-state";
import type { ImportReport } from "@/lib/services/admin";
import { formatEUR } from "@/lib/utils";

const IDLE: ActionState = { status: "idle" };

export function ProviderForm({ provider }: { provider?: Provider }) {
  const [state, action, pending] = useActionState(saveProviderAction, IDLE);
  const e = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  const p = provider?.id ?? "new-provider";
  return (
    <form action={action} className="space-y-3">
      {state.status !== "idle" && <Alert variant={state.status === "success" ? "success" : "error"} title={state.message} />}
      {provider && <input type="hidden" name="id" value={provider.id} />}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field id={`${p}-name`} label="Nombre" required error={e.name}>
          <Input {...fieldA11y(`${p}-name`, e.name)} name="name" defaultValue={provider?.name} maxLength={160} />
        </Field>
        <Field id={`${p}-type`} label="Tipo de proveedor" required>
          <Select id={`${p}-type`} name="provider_type" defaultValue={provider?.provider_type ?? "agency"}>
            {PROVIDER_TYPE_KEYS.map((k) => <option key={k} value={k}>{PROVIDER_TYPES[k]}</option>)}
          </Select>
        </Field>
        <Field id={`${p}-int`} label="Integración">
          <Select id={`${p}-int`} name="integration_type" defaultValue={provider?.integration_type ?? "manual"}>
            {INTEGRATION_TYPE_KEYS.map((k) => <option key={k} value={k}>{INTEGRATION_TYPES[k]}</option>)}
          </Select>
        </Field>
        <Field id={`${p}-agr`} label="Acuerdo comercial" hint="Solo se importan ofertas con acuerdo vigente">
          <Select id={`${p}-agr`} name="agreement_status" defaultValue={provider?.agreement_status ?? "pending"} aria-describedby={`${p}-agr-hint`}>
            {AGREEMENT_STATUS_KEYS.map((k) => <option key={k} value={k}>{AGREEMENT_STATUSES[k]}</option>)}
          </Select>
        </Field>
        <Field id={`${p}-web`} label="Web" error={e.website}>
          <Input {...fieldA11y(`${p}-web`, e.website)} name="website" type="url" placeholder="https://" defaultValue={provider?.website ?? ""} />
        </Field>
        <Field id={`${p}-mail`} label="Email de contacto" error={e.contact_email}>
          <Input {...fieldA11y(`${p}-mail`, e.contact_email)} name="contact_email" type="email" defaultValue={provider?.contact_email ?? ""} />
        </Field>
        <Field id={`${p}-tel`} label="Teléfono" error={e.contact_phone}>
          <Input {...fieldA11y(`${p}-tel`, e.contact_phone)} name="contact_phone" type="tel" defaultValue={provider?.contact_phone ?? ""} />
        </Field>
      </div>
      <Field id={`${p}-notes`} label="Notas internas (condiciones del acuerdo, contacto comercial…)">
        <Textarea id={`${p}-notes`} name="notes" rows={2} maxLength={2000} defaultValue={provider?.notes ?? ""} />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox name="active" defaultChecked={provider?.active ?? true} />Proveedor activo
      </label>
      <Button type="submit" size="sm" disabled={pending}>{pending && <Loader2 className="animate-spin" aria-hidden />}{provider ? "Guardar proveedor" : "Crear proveedor"}</Button>
    </form>
  );
}

const IMPORT_IDLE: ActionState<ImportReport> = { status: "idle" };

export function FeedImportForm({ providerId, disabled }: { providerId: string; disabled: boolean }) {
  const [state, action, pending] = useActionState(importFeedAction, IMPORT_IDLE);
  const report = state.status === "success" ? state.data : undefined;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="provider_id" value={providerId} />
      {state.status !== "idle" && <Alert variant={state.status === "success" ? "success" : "error"} title={state.message} />}
      {report && report.errors.length > 0 && (
        <Alert variant="warning" title="Ofertas no importadas">
          <ul className="list-inside list-disc">{report.errors.slice(0, 20).map((er, i) => <li key={i}><code>{er.ref}</code>: {er.message}</li>)}</ul>
        </Alert>
      )}
      <Field id="feed-file" label="Archivo JSON del proveedor">
        <Input id="feed-file" name="file" type="file" accept="application/json,.json" disabled={disabled} />
      </Field>
      <Field id="feed-text" label="… o pega el contenido" hint="Formato tripclass.offers.v1 · máx. 1 MB · máx. 500 ofertas">
        <Textarea id="feed-text" name="feed" rows={6} disabled={disabled} className="font-mono text-xs" placeholder='{"format": "tripclass.offers.v1", "offers": [ … ]}' aria-describedby="feed-text-hint" />
      </Field>
      <p className="text-xs text-muted">
        Las ofertas nuevas se crean como <strong>borrador</strong> y con datos «pendientes de verificar»: revísalas antes de publicarlas.
        Si una referencia ya existe, se actualizan sus datos y tarifas (manteniendo su estado de publicación) y se registra el cambio en el historial de precios.
      </p>
      <Button type="submit" size="sm" disabled={pending || disabled}>{pending ? <Loader2 className="animate-spin" aria-hidden /> : <FileJson aria-hidden />}Importar ofertas</Button>
    </form>
  );
}

export function MarginForm({ margin }: { margin: MarginSettings }) {
  const [state, action, pending] = useActionState(updateMarginAction, IDLE);
  const [percent, setPercent] = useState(String(margin.margin_percent));
  const [cap, setCap] = useState(String(margin.margin_cap_per_person));
  const e = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  const m = { margin_percent: Number(percent) || 0, margin_cap_per_person: Number(cap) || 0 };
  const valid = Number.isFinite(Number(percent)) && Number.isFinite(Number(cap));
  return (
    <form action={action} className="space-y-5">
      {state.status !== "idle" && <Alert variant={state.status === "success" ? "success" : "error"} title={state.message} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="margin-percent" label="Porcentaje sobre el coste (%)" required error={e.margin_percent}>
          <Input {...fieldA11y("margin-percent", e.margin_percent)} name="margin_percent" type="number" step="0.1" min={0} max={50} value={percent} onChange={(ev) => setPercent(ev.target.value)} />
        </Field>
        <Field id="margin-cap" label="Máximo por persona (€)" required error={e.margin_cap_per_person}>
          <Input {...fieldA11y("margin-cap", e.margin_cap_per_person)} name="margin_cap_per_person" type="number" step="1" min={0} max={5000} value={cap} onChange={(ev) => setCap(ev.target.value)} />
        </Field>
      </div>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-left text-sm">
          <caption className="px-4 pt-3 text-left text-xs font-semibold uppercase tracking-wide text-muted">Ejemplos con la configuración del formulario</caption>
          <thead className="text-navy-900"><tr><th scope="col" className="px-4 py-2">Coste por persona</th><th scope="col" className="px-4 py-2">Margen</th><th scope="col" className="px-4 py-2">Precio final</th></tr></thead>
          <tbody>
            {[500, 1000, 1500, 3000, 4000].map((cost) => {
              const final = valid ? finalPrice(cost, m) : cost;
              return (
                <tr key={cost} className="border-t border-border">
                  <td className="px-4 py-2">{formatEUR(cost)}</td>
                  <td className="px-4 py-2">+{formatEUR(final - cost)}</td>
                  <td className="px-4 py-2 font-semibold">{formatEUR(final)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" aria-hidden />}Guardar márgenes y recalcular precios</Button>
    </form>
  );
}
