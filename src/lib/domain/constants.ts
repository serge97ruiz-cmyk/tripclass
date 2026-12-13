/**
 * Domain vocabularies. Values (keys) are stable identifiers stored in the
 * database; labels are the Spanish UI text. Keep in sync with the CHECK
 * constraints in supabase/migrations.
 */

export const GROUP_TYPES = {
  educational: "Centro educativo",
  students: "Estudiantes",
  associations: "Asociación o club",
  corporate: "Empresa",
  private: "Grupo privado",
  other: "Otro grupo organizado",
} as const;
export type GroupType = keyof typeof GROUP_TYPES;
export const GROUP_TYPE_KEYS = Object.keys(GROUP_TYPES) as [GroupType, ...GroupType[]];

export const GROUP_TYPE_DESCRIPTIONS: Record<GroupType, string> = {
  educational: "Colegios, institutos, universidades y FP",
  students: "Fin de carrera, graduaciones y viajes universitarios",
  associations: "Culturales, deportivas, musicales y recreativas",
  corporate: "Incentivos, convenciones y team building",
  private: "Amigos, familias y colectivos",
  other: "Cualquier otro grupo organizado",
};

/** Interests double as trip categories (one main category + secondary interests). */
export const INTERESTS = {
  culture: "Cultura e historia",
  leisure: "Ocio y entretenimiento",
  adventure: "Aventura y naturaleza",
  beach: "Playa y diversión",
  sport: "Deporte",
  music: "Música y espectáculos",
  languages: "Idiomas y aprendizaje",
  gastronomy: "Gastronomía",
  combined: "Viajes combinados",
} as const;
export type Interest = keyof typeof INTERESTS;
export const INTEREST_KEYS = Object.keys(INTERESTS) as [Interest, ...Interest[]];

export const SEASONS = {
  spring: "Primavera",
  summer: "Verano",
  autumn: "Otoño",
  winter: "Invierno",
} as const;
export type Season = keyof typeof SEASONS;
export const SEASON_KEYS = Object.keys(SEASONS) as [Season, ...Season[]];

/** Pricing rules may apply to a specific season or to all of them. */
export const PRICING_SEASONS = { all: "Todo el año", ...SEASONS } as const;
export type PricingSeason = keyof typeof PRICING_SEASONS;
export const PRICING_SEASON_KEYS = Object.keys(PRICING_SEASONS) as [PricingSeason, ...PricingSeason[]];

export const REGIONS = {
  spain: "España",
  europe: "Europa",
  africa: "África",
  america: "América",
  asia: "Asia",
  oceania: "Oceanía",
} as const;
export type Region = keyof typeof REGIONS;
export const REGION_KEYS = Object.keys(REGIONS) as [Region, ...Region[]];

export const PUBLICATION_STATUSES = {
  draft: "Borrador",
  published: "Publicado",
  unpublished: "Despublicado",
  archived: "Archivado",
} as const;
export type PublicationStatus = keyof typeof PUBLICATION_STATUSES;
export const PUBLICATION_STATUS_KEYS = Object.keys(PUBLICATION_STATUSES) as [PublicationStatus, ...PublicationStatus[]];

/** Reliability of the commercial data of a trip. */
export const DATA_STATUSES = {
  demo: "DEMO",
  pending: "Pendiente de confirmar",
  verified: "Verificado",
} as const;
export type DataStatus = keyof typeof DATA_STATUSES;
export const DATA_STATUS_KEYS = Object.keys(DATA_STATUSES) as [DataStatus, ...DataStatus[]];

/** Own packages vs. third-party (future providers, agencies, operators). */
export const SOURCE_TYPES = {
  own: "Paquete propio",
  third_party: "Proveedor externo",
} as const;
export type SourceType = keyof typeof SOURCE_TYPES;
export const SOURCE_TYPE_KEYS = Object.keys(SOURCE_TYPES) as [SourceType, ...SourceType[]];

export const INQUIRY_STATUSES = {
  new: "Nueva",
  in_review: "En revisión",
  contacted: "Contactado",
  quote_sent: "Presupuesto enviado",
  closed: "Cerrada",
  discarded: "Descartada",
} as const;
export type InquiryStatus = keyof typeof INQUIRY_STATUSES;
export const INQUIRY_STATUS_KEYS = Object.keys(INQUIRY_STATUSES) as [InquiryStatus, ...InquiryStatus[]];

export const INQUIRY_SOURCES = {
  quote: "Solicitud de presupuesto",
  trip: "Ficha de viaje",
  contact: "Formulario de contacto",
} as const;
export type InquirySource = keyof typeof INQUIRY_SOURCES;
export const INQUIRY_SOURCE_KEYS = Object.keys(INQUIRY_SOURCES) as [InquirySource, ...InquirySource[]];

export const SPECIAL_NEEDS = {
  accessibility: "Accesibilidad / movilidad reducida",
  dietary: "Alergias o dietas especiales",
  minors: "Grupo con menores",
  medical: "Atención médica específica",
} as const;
export type SpecialNeed = keyof typeof SPECIAL_NEEDS;
export const SPECIAL_NEED_KEYS = Object.keys(SPECIAL_NEEDS) as [SpecialNeed, ...SpecialNeed[]];

export const ACCOMMODATION_TYPES = {
  hotel: "Hotel",
  hostel: "Albergue",
  apartment: "Apartamentos",
  camp: "Campamento",
  residence: "Residencia",
  other: "Otro",
} as const;
export type AccommodationType = keyof typeof ACCOMMODATION_TYPES;
export const ACCOMMODATION_TYPE_KEYS = Object.keys(ACCOMMODATION_TYPES) as [AccommodationType, ...AccommodationType[]];

export const TRANSPORT_TYPES = {
  bus: "Autocar",
  plane: "Avión",
  train: "Tren",
  ferry: "Ferry",
  other: "Otro",
} as const;
export type TransportType = keyof typeof TRANSPORT_TYPES;
export const TRANSPORT_TYPE_KEYS = Object.keys(TRANSPORT_TYPES) as [TransportType, ...TransportType[]];

export const SERVICE_TYPES = {
  insurance: "Seguro",
  guide: "Guía / monitor",
  meals: "Comidas",
  tickets: "Entradas",
  coordination: "Coordinación",
  other: "Otro",
} as const;
export type ServiceType = keyof typeof SERVICE_TYPES;
export const SERVICE_TYPE_KEYS = Object.keys(SERVICE_TYPES) as [ServiceType, ...ServiceType[]];

/** Spanish departure cities offered in forms (free text is also accepted). */
export const SPANISH_CITIES = [
  "A Coruña", "Albacete", "Alicante", "Almería", "Ávila", "Badajoz", "Barcelona", "Bilbao",
  "Burgos", "Cáceres", "Cádiz", "Castellón", "Ciudad Real", "Córdoba", "Cuenca", "Girona",
  "Granada", "Guadalajara", "Huelva", "Huesca", "Jaén", "León", "Lleida", "Logroño", "Lugo",
  "Madrid", "Málaga", "Murcia", "Ourense", "Oviedo", "Palencia", "Palma", "Pamplona",
  "Pontevedra", "Salamanca", "San Sebastián", "Santander", "Santiago de Compostela", "Segovia",
  "Sevilla", "Soria", "Tarragona", "Teruel", "Toledo", "Valencia", "Valladolid", "Vigo",
  "Vitoria", "Zamora", "Zaragoza", "Las Palmas de Gran Canaria", "Santa Cruz de Tenerife",
] as const;
