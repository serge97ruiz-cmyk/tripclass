import type { Interest, Region } from "@/lib/domain/constants";
import type { Category, Destination } from "@/lib/domain/types";
import { demoId } from "./ids";

const img = (id: string, w = 1600) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=80`;
export { img as unsplash };

export const CATEGORY_SEED: Array<Omit<Category, "id"> & { sort: number }> = [
  { slug: "culture", name: "Cultura e historia", description: "Museos, monumentos y patrimonio con guías especializados.", icon: "landmark", sort: 1 },
  { slug: "leisure", name: "Ocio y entretenimiento", description: "Parques temáticos, espectáculos y experiencias para disfrutar en grupo.", icon: "ferris-wheel", sort: 2 },
  { slug: "adventure", name: "Aventura y naturaleza", description: "Multiaventura, senderismo y espacios naturales con monitores titulados.", icon: "mountain", sort: 3 },
  { slug: "beach", name: "Playa y diversión", description: "Sol, mar y actividades náuticas para celebrar en grupo.", icon: "sun", sort: 4 },
  { slug: "sport", name: "Deporte", description: "Esquí, surf, regatas y torneos con instalaciones preparadas.", icon: "trophy", sort: 5 },
  { slug: "music", name: "Música y espectáculos", description: "Conciertos, festivales, musicales y encuentros de coros y bandas.", icon: "music", sort: 6 },
  { slug: "languages", name: "Idiomas y aprendizaje", description: "Cursos de idiomas, inmersión lingüística y talleres educativos.", icon: "languages", sort: 7 },
  { slug: "gastronomy", name: "Gastronomía", description: "Rutas gastronómicas, talleres de cocina y visitas a productores.", icon: "utensils", sort: 8 },
  { slug: "combined", name: "Viajes combinados", description: "Varias ciudades o experiencias en un mismo itinerario.", icon: "route", sort: 9 },
];

export const CATEGORIES: Category[] = CATEGORY_SEED.map(({ sort: _sort, ...c }) => ({ ...c, id: demoId("category", c.slug) }));

export const categoryId = (slug: Interest) => demoId("category", slug);

type DestinationSeed = Omit<Destination, "id" | "area"> & { key: string };

const D = (
  key: string, city: string, country: string, region: Region, lat: number, lng: number,
  description: string, images: string[],
): DestinationSeed => ({ key, city, country, region, latitude: lat, longitude: lng, description, images: images.map((i) => img(i)) });

export const DESTINATION_SEED: DestinationSeed[] = [
  D("madrid", "Madrid", "España", "spain", 40.4168, -3.7038, "Capital cultural con el Prado, el Reina Sofía y una oferta de musicales única en España.", ["photo-1539037116277-4db20889f2d4", "photo-1543783207-ec64e4d95325"]),
  D("barcelona", "Barcelona", "España", "spain", 41.3874, 2.1686, "Modernismo, ciencia y Mediterráneo en una ciudad ideal para grupos escolares.", ["photo-1583422409516-2895a77efded", "photo-1523531294919-4bcd7c65e216"]),
  D("sevilla", "Sevilla", "España", "spain", 37.3891, -5.9845, "Puerta de entrada a la Andalucía monumental: Sevilla, Córdoba y Granada.", ["photo-1515443961218-a51367888e4b", "photo-1559386081-325882507af7"]),
  D("jaca", "Jaca", "España", "spain", 42.5700, -0.5499, "Base en el Pirineo aragonés para actividades de montaña y multiaventura.", ["photo-1464822759023-fed622ff2c3b"]),
  D("cangas", "Cangas de Onís", "España", "spain", 43.3510, -5.1290, "Picos de Europa, descenso del Sella y naturaleza atlántica.", ["photo-1506905925346-21bda4d32df4"]),
  D("sierra-nevada", "Sierra Nevada", "España", "spain", 37.0960, -3.3980, "Estación de esquí más meridional de Europa, a 30 minutos de Granada.", ["photo-1551698618-1dfe5d97d256"]),
  D("palma", "Palma", "España", "spain", 39.5696, 2.6502, "Calas, actividades náuticas y ambiente para celebraciones de fin de curso.", ["photo-1507525428034-b723cf961d3e"]),
  D("salou", "Salou", "España", "spain", 41.0766, 1.1418, "Costa Dorada con parques temáticos y playas de aguas tranquilas.", ["photo-1505761671935-60b3a7427bad"]),
  D("tenerife", "Tenerife", "España", "spain", 28.2916, -16.6291, "El Teide, cetáceos y naturaleza volcánica con clima suave todo el año.", ["photo-1576487236230-eaa4afe9b453"]),
  D("san-sebastian", "San Sebastián", "España", "spain", 43.3183, -1.9812, "Capital gastronómica: pintxos, sociedades gastronómicas y la bahía de La Concha.", ["photo-1570698473651-b2de99bae12f"]),
  D("valencia", "Valencia", "España", "spain", 39.4699, -0.3763, "Ciudad de las Artes y las Ciencias, Albufera y regatas en el Mediterráneo.", ["photo-1599302592205-d7d683c83eea"]),
  D("roma", "Roma", "Italia", "europe", 41.9028, 12.4964, "La Roma clásica y el Vaticano: historia viva para cualquier grupo.", ["photo-1552832230-c0197dd311b5", "photo-1531572753322-ad063cecc140"]),
  D("florencia", "Florencia", "Italia", "europe", 43.7696, 11.2558, "Cuna del Renacimiento y puerta de la Toscana vinícola.", ["photo-1541370976299-4d24ebbc9077"]),
  D("paris", "París", "Francia", "europe", 48.8566, 2.3522, "Museos, monumentos y parques temáticos en un mismo viaje.", ["photo-1502602898657-3e91760cbb34", "photo-1499856871958-5b9627545d1a"]),
  D("londres", "Londres", "Reino Unido", "europe", 51.5072, -0.1276, "Inmersión en inglés con museos gratuitos y el mejor teatro musical.", ["photo-1513635269975-59663e0ac1ad", "photo-1529655683826-aba9b3e77383"]),
  D("dublin", "Dublín", "Irlanda", "europe", 53.3498, -6.2603, "Cursos de inglés con familias anfitrionas y excursiones por Irlanda.", ["photo-1549918864-48ac978761a4"]),
  D("amsterdam", "Ámsterdam", "Países Bajos", "europe", 52.3676, 4.9041, "Canales, bicicletas y museos, combinable con Bruselas y Brujas.", ["photo-1534351590666-13e3e96b5017", "photo-1512470876302-972faa2aa9a4"]),
  D("berlin", "Berlín", "Alemania", "europe", 52.52, 13.405, "Historia del siglo XX, memoria y cultura contemporánea.", ["photo-1560969184-10fe8719e047", "photo-1587330979470-3595ac045ab0"]),
  D("praga", "Praga", "República Checa", "europe", 50.0755, 14.4378, "Ciudad medieval y punto de partida de la ruta imperial por Viena y Budapest.", ["photo-1541849546-216549ae216d", "photo-1519677100203-a0e668c92439"]),
  D("lisboa", "Lisboa", "Portugal", "europe", 38.7223, -9.1393, "Tranvías, miradores y gastronomía, a un día de autocar de muchas ciudades españolas.", ["photo-1585208798174-6cedd86e019a", "photo-1555881400-74d7acaacd8b"]),
  D("edimburgo", "Edimburgo", "Reino Unido", "europe", 55.9533, -3.1883, "Festivales de música y artes escénicas en una ciudad Patrimonio de la Humanidad.", ["photo-1506377585622-bedcbb027afc"]),
  D("viena", "Viena", "Austria", "europe", 48.2082, 16.3738, "Capital de la música clásica: auditorios, conservatorios y encuentros corales.", ["photo-1516550893923-42d28e5677af"]),
  D("marrakech", "Marrakech", "Marruecos", "africa", 31.6295, -7.9811, "Zocos, riads y el desierto de Agafay a una hora de la ciudad.", ["photo-1597212618440-806262de4f6b", "photo-1489749798305-4fea3ae63d43"]),
  D("nueva-york", "Nueva York", "Estados Unidos", "america", 40.7128, -74.006, "Broadway, museos y la ciudad que nunca duerme.", ["photo-1496442226666-8d4d0e62e6e9", "photo-1534430480872-3498386e7856"]),
  D("costa-rica", "San José", "Costa Rica", "america", 9.9281, -84.0907, "Biodiversidad, volcanes y proyectos de conservación.", ["photo-1518259102261-b40117eabbc9"]),
  D("tokio", "Tokio", "Japón", "asia", 35.6762, 139.6503, "Tradición y tecnología, con extensión a Kioto.", ["photo-1540959733332-eab4deabeeaf", "photo-1493976040374-85c8e12f0c0e"]),
];

/** Wider areas (autonomous communities, regions) used to match searches like "Andalucía". */
const AREAS: Record<string, string> = {
  madrid: "Comunidad de Madrid", barcelona: "Cataluña", sevilla: "Andalucía", jaca: "Aragón", cangas: "Asturias",
  "sierra-nevada": "Andalucía", palma: "Islas Baleares", salou: "Cataluña", tenerife: "Canarias",
  "san-sebastian": "País Vasco", valencia: "Comunitat Valenciana", roma: "Lacio", florencia: "Toscana",
  londres: "Inglaterra", edimburgo: "Escocia", amsterdam: "Países Bajos y Bélgica", praga: "Europa Central",
  viena: "Europa Central", lisboa: "Portugal", "costa-rica": "Centroamérica",
};

export const DESTINATIONS: Destination[] = DESTINATION_SEED.map(({ key, ...d }) => ({ ...d, area: AREAS[key] ?? null, id: demoId("destination", key) }));

export const destinationId = (key: string) => {
  if (!DESTINATION_SEED.some((d) => d.key === key)) throw new Error(`Unknown demo destination: ${key}`);
  return demoId("destination", key);
};

export const destinationImages = (key: string) => DESTINATION_SEED.find((d) => d.key === key)?.images ?? [];

export const HERO_IMAGE = img("photo-1527631746610-bca00a040d60", 2000);
export const GROUP_IMAGE = img("photo-1529156069898-49953e39b3ac", 1400);
