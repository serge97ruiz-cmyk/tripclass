import type { Provider } from "@/lib/domain/types";
import { demoId } from "./ids";

/**
 * FICTITIOUS demo providers. They do not represent real companies and there
 * is no live integration behind them: they only illustrate how offers from
 * different kinds of providers are stored, priced and compared.
 */
const P = (
  key: string,
  name: string,
  provider_type: Provider["provider_type"],
  integration_type: Provider["integration_type"],
  agreement_status: Provider["agreement_status"],
  notes: string,
): Provider & { key: string } => ({
  key,
  id: demoId("provider", key),
  name: `${name} (DEMO)`,
  provider_type,
  integration_type,
  agreement_status,
  website: null,
  contact_email: null,
  contact_phone: null,
  notes: `Proveedor ficticio de demostración. ${notes}`,
  active: true,
  is_demo: true,
  created_at: "2026-12-01T10:00:00.000Z",
  updated_at: "2026-12-01T10:00:00.000Z",
});

export const PROVIDER_SEED = [
  P("peninsular", "Mayorista Peninsular", "wholesaler", "feed", "active", "Circuitos en autocar por España; catálogo mensual en JSON."),
  P("agencia", "Agencia Grupos Centro", "agency", "manual", "active", "Ofertas cargadas a mano a partir de sus presupuestos."),
  P("europa", "Operador Europa Escolar", "tour_operator", "api", "pending", "API en negociación; de momento, ofertas cargadas a mano."),
  P("idiomas", "Programas de Idiomas", "tour_operator", "manual", "active", "Cursos de idiomas con alojamiento."),
  P("aventura", "Turismo Activo Montaña", "guides", "manual", "active", "Multiaventura, deporte y guías de montaña."),
  P("hoteles", "Cadena Hotelera Costa", "accommodation", "feed", "active", "Hoteles vacacionales con tarifas de grupo."),
  P("autocares", "Autocares del Norte", "transport", "manual", "pending", "Transporte en autocar; sin paquetes publicados."),
  P("actividades", "Experiencias Culturales", "activities", "manual", "active", "Visitas guiadas, talleres y espectáculos."),
];

export type ProviderKey = (typeof PROVIDER_SEED)[number]["key"];

export const DEMO_PROVIDERS: Provider[] = PROVIDER_SEED.map(({ key: _key, ...p }) => p);

export const providerId = (key: string) => {
  if (!PROVIDER_SEED.some((p) => p.key === key)) throw new Error(`Unknown demo provider: ${key}`);
  return demoId("provider", key);
};
