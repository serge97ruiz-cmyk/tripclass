import { fieldErrors, inquiryInputSchema } from "@/lib/domain/schemas";
import type { TripRepository } from "@/lib/data/repository";
import { RepositoryError } from "@/lib/data/repository";
import type { ActionState } from "./action-state";

/** Name of the hidden anti-spam field: humans leave it empty. */
export const HONEYPOT_FIELD = "website";

export type RawForm = Record<string, string | string[] | undefined>;

export function formDataToObject(fd: FormData): RawForm {
  const out: RawForm = {};
  for (const key of new Set(fd.keys())) {
    const all = fd.getAll(key).filter((v): v is string => typeof v === "string");
    out[key] = all.length > 1 ? all : all[0];
  }
  return out;
}

function echoValues(raw: RawForm): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) if (typeof v === "string" && k !== HONEYPOT_FIELD) out[k] = v.slice(0, 2000);
  return out;
}

/**
 * Validates and stores a quote/information request. Only the fields needed
 * to answer the request are stored (data minimisation).
 */
export async function submitInquiry(raw: RawForm, repo: TripRepository): Promise<ActionState<{ id: string }>> {
  if (typeof raw[HONEYPOT_FIELD] === "string" && raw[HONEYPOT_FIELD].trim() !== "") {
    // Pretend success to bots, store nothing.
    return { status: "success", message: "Solicitud recibida" };
  }
  const parsed = inquiryInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Revisa los campos marcados", fieldErrors: fieldErrors(parsed.error), values: echoValues(raw) };
  }
  const { privacy_accepted: _consent, ...input } = parsed.data;
  try {
    const { id } = await repo.createInquiry(input);
    return { status: "success", message: "¡Solicitud enviada! Te responderemos en un plazo máximo de 48 horas laborables.", data: { id } };
  } catch (e) {
    const msg = e instanceof RepositoryError && e.code === "validation" ? e.message : "No hemos podido enviar la solicitud. Inténtalo de nuevo en unos minutos.";
    if (!(e instanceof RepositoryError)) console.error("[inquiry]", e);
    return { status: "error", message: msg, values: echoValues(raw) };
  }
}
