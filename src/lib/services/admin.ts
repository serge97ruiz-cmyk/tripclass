import { PUBLICATION_STATUS_KEYS, type PublicationStatus } from "@/lib/domain/constants";
import {
  destinationInputSchema, fieldErrors, inquiryStatusUpdateSchema, tripInputSchema,
} from "@/lib/domain/schemas";
import type { SessionUser } from "@/lib/domain/types";
import { RepositoryError, type TripRepository } from "@/lib/data/repository";
import type { ActionState } from "./action-state";

export class ForbiddenError extends Error {
  constructor() {
    super("No tienes permisos para realizar esta acción");
    this.name = "ForbiddenError";
  }
}

/** Every admin service starts here: authorisation is checked server-side. */
export function ensureAdmin(user: SessionUser | null): asserts user is SessionUser {
  if (!user || user.role !== "admin") throw new ForbiddenError();
}

function repoError(e: unknown): ActionState<never> {
  if (e instanceof RepositoryError) return { status: "error", message: e.message };
  console.error("[admin]", e);
  return { status: "error", message: "Ha ocurrido un error inesperado" };
}

export async function saveTrip(user: SessionUser | null, repo: TripRepository, payload: unknown): Promise<ActionState<{ id: string; slug: string }>> {
  ensureAdmin(user);
  const parsed = tripInputSchema.safeParse(payload);
  if (!parsed.success) return { status: "error", message: "Revisa los campos marcados", fieldErrors: fieldErrors(parsed.error) };
  try {
    const saved = await repo.saveTrip(parsed.data);
    return { status: "success", message: "Viaje guardado", data: saved };
  } catch (e) {
    return repoError(e);
  }
}

export async function setTripStatus(user: SessionUser | null, repo: TripRepository, id: string, status: string): Promise<ActionState> {
  ensureAdmin(user);
  if (!(PUBLICATION_STATUS_KEYS as readonly string[]).includes(status)) return { status: "error", message: "Estado no válido" };
  try {
    await repo.setTripStatus(id, status as PublicationStatus);
    return { status: "success", message: "Estado actualizado" };
  } catch (e) {
    return repoError(e);
  }
}

export async function saveDestination(user: SessionUser | null, repo: TripRepository, payload: unknown): Promise<ActionState<{ id: string }>> {
  ensureAdmin(user);
  const parsed = destinationInputSchema.safeParse(payload);
  if (!parsed.success) return { status: "error", message: "Revisa los campos marcados", fieldErrors: fieldErrors(parsed.error) };
  try {
    return { status: "success", message: "Destino guardado", data: await repo.saveDestination(parsed.data) };
  } catch (e) {
    return repoError(e);
  }
}

export async function deleteDestination(user: SessionUser | null, repo: TripRepository, id: string): Promise<ActionState> {
  ensureAdmin(user);
  try {
    await repo.deleteDestination(id);
    return { status: "success", message: "Destino eliminado" };
  } catch (e) {
    return repoError(e);
  }
}

export async function updateInquiry(user: SessionUser | null, repo: TripRepository, payload: unknown): Promise<ActionState> {
  ensureAdmin(user);
  const parsed = inquiryStatusUpdateSchema.safeParse(payload);
  if (!parsed.success) return { status: "error", message: "Datos no válidos", fieldErrors: fieldErrors(parsed.error) };
  try {
    await repo.updateInquiry(parsed.data.id, { status: parsed.data.status, internal_notes: parsed.data.internal_notes ?? null });
    return { status: "success", message: "Solicitud actualizada" };
  } catch (e) {
    return repoError(e);
  }
}
