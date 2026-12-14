import type { IntegrationType } from "@/lib/domain/constants";
import type { Provider } from "@/lib/domain/types";

/**
 * How offers reach TripClass from each provider. Only authorised channels
 * are supported: manual entry, feeds/exports the provider sends under an
 * agreement, or the provider's official API. TripClass never scrapes
 * websites or resells offers without a commercial agreement.
 *
 * To connect a provider's API, implement an ApiAdapter that calls the API
 * with the credentials agreed with the provider (stored as server-side
 * environment variables) and returns a "tripclass.offers.v1" feed; then
 * register it in API_ADAPTERS under the provider's id. The import pipeline
 * (validation, margin, history) is the same as for feeds.
 */
export interface ApiAdapter {
  /** Returns the provider's current offers in tripclass.offers.v1 format. */
  fetchFeed(provider: Provider): Promise<unknown>;
}

/** No provider API is connected yet. */
export const API_ADAPTERS: Record<string, ApiAdapter> = {};

export type ConnectionStatus =
  | { kind: "manual"; ready: true; message: string }
  | { kind: "feed"; ready: boolean; message: string }
  | { kind: "api"; ready: boolean; message: string };

export function connectionStatus(provider: Provider): ConnectionStatus {
  const agreement = provider.agreement_status === "active";
  const kind: IntegrationType = provider.integration_type;
  if (kind === "manual") return { kind, ready: true, message: "Las ofertas se cargan a mano desde el panel." };
  if (kind === "feed") {
    return agreement
      ? { kind, ready: true, message: "Importa el catálogo que envía el proveedor (JSON tripclass.offers.v1)." }
      : { kind, ready: false, message: "Sin acuerdo vigente: no se pueden importar ofertas." };
  }
  if (!agreement) return { kind, ready: false, message: "Sin acuerdo vigente: la API no puede usarse." };
  return API_ADAPTERS[provider.id]
    ? { kind, ready: true, message: "API conectada." }
    : { kind, ready: false, message: "API pendiente de integrar: no hay adaptador configurado. Mientras tanto, usa la importación de feed." };
}
