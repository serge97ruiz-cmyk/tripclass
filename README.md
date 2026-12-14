# TripClass

> **Tu grupo. Vuestro viaje. Nuestra búsqueda.**

TripClass es una plataforma de **búsqueda inteligente de ofertas de viajes para grupos** de distintos proveedores (agencias, mayoristas, operadores turísticos, alojamientos, transporte, actividades y guías). Está pensada para colegios e institutos, universidades, asociaciones culturales, clubes deportivos, empresas, organizaciones profesionales, grupos de amigos, familias, personas mayores y otros colectivos, con España como mercado inicial.

El usuario describe su viaje (en lenguaje natural o con filtros) y TripClass interpreta tipo de grupo, participantes, salida, destino, fechas, duración, presupuesto, alojamiento, transporte, régimen, actividades y necesidades; puntúa cada oferta de forma explicable, la ordena por **adecuación** (no solo por precio), muestra el **precio final** por persona y permite comparar hasta tres ofertas y pedir presupuesto. El panel de administración gestiona proveedores, ofertas, costes de origen, márgenes, vigencias, historial de precios y solicitudes.

Esta fase **no** incluye pagos ni reservas. Los precios se calculan a partir de la tarifa del proveedor y están sujetos a confirmación de disponibilidad. Proveedores, márgenes y formato de feed: [docs/proveedores.md](docs/proveedores.md).

---

## Índice

1. [Stack](#stack)
2. [Puesta en marcha rápida (modo demo)](#puesta-en-marcha-rápida-modo-demo)
3. [Variables de entorno](#variables-de-entorno)
4. [Configurar Supabase](#configurar-supabase)
5. [Crear el primer administrador](#crear-el-primer-administrador)
6. [Despliegue en Vercel](#despliegue-en-vercel)
7. [Arquitectura y módulos](#arquitectura-y-módulos)
8. [Estructura de la base de datos](#estructura-de-la-base-de-datos)
9. [Búsqueda, puntuación y tarifas](#búsqueda-puntuación-y-tarifas)
10. [Integración con IA](#integración-con-ia)
11. [Seguridad](#seguridad)
12. [Tests](#tests)
13. [Datos de demostración](#datos-de-demostración)
14. [Limitaciones conocidas y siguientes pasos](#limitaciones-conocidas-y-siguientes-pasos)

---

## Stack

| Capa | Tecnología |
| --- | --- |
| Framework | Next.js 16 (App Router, Turbopack, Cache Components / PPR) |
| UI | React 19, TypeScript, Tailwind CSS v4, componentes estilo shadcn/ui (cva + tailwind-merge), lucide-react |
| Datos | Supabase (PostgreSQL, Auth, RLS) |
| Validación | Zod 4 (servidor y formularios) |
| IA | OpenAI Chat Completions con *structured outputs*, solo en servidor |
| Tests | Vitest (unitarios), Playwright (E2E), SQL contra PostgreSQL (RLS) |
| Despliegue | Vercel |

Requisitos: **Node.js ≥ 20.9** y npm.

---

## Puesta en marcha rápida (modo demo)

Sin Supabase la aplicación arranca en **modo demo**: el catálogo (26 viajes de ejemplo) vive en memoria y los cambios del panel se pierden al reiniciar. Es ideal para evaluar el producto o desarrollar la interfaz.

```bash
npm install
```

```bash
cp .env.example .env.local
```

Para poder entrar en `/admin` en modo demo, rellena en `.env.local` `DEMO_ADMIN_EMAIL`, `DEMO_ADMIN_PASSWORD` y `AUTH_SECRET` (≥ 32 caracteres aleatorios).

```bash
npm run dev
```

Abre <http://localhost:3000>.

Scripts disponibles:

| Script | Uso |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` / `npm start` | Build y servidor de producción |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm test` | Tests unitarios (Vitest) |
| `npm run test:e2e` | Tests E2E (Playwright; requiere `npm run build` antes) |
| `npm run test:db` | Tests de esquema y RLS contra un PostgreSQL local |
| `npm run db:seed-sql` | Regenera `supabase/seed.sql` a partir de los datos demo |

---

## Variables de entorno

Todas están documentadas en [`.env.example`](./.env.example). Nunca subas `.env.local` (está en `.gitignore`).

| Variable | Obligatoria | Ámbito | Descripción |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Para producción | Público | URL del proyecto Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (o `..._ANON_KEY`) | Para producción | Público | Clave pública; los datos se protegen con RLS |
| `OPENAI_API_KEY` | No | **Solo servidor** | Activa la interpretación con IA. Sin ella se usa el intérprete local |
| `OPENAI_MODEL` | No | Servidor | Por defecto `gpt-4.1-mini` |
| `OPENAI_BASE_URL` | No | Servidor | Endpoint compatible alternativo |
| `NEXT_PUBLIC_SITE_URL` | Recomendada | Público | URL canónica del sitio |
| `DEMO_ADMIN_EMAIL`, `DEMO_ADMIN_PASSWORD`, `AUTH_SECRET` | Solo modo demo | Servidor | Administrador local; se ignoran si Supabase está configurado |

La aplicación **no usa** la `service_role` key de Supabase: todas las operaciones van con la sesión del usuario y las políticas RLS deciden.

---

## Configurar Supabase

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. Aplica el esquema. Opción A, con la CLI:
   ```bash
   npx supabase link --project-ref <tu-project-ref>
   ```
   ```bash
   npx supabase db push
   ```
   Opción B: ejecuta en el *SQL Editor*, en orden, `supabase/migrations/20261213000000_init.sql` y `supabase/migrations/20261214000000_providers_offers_margins.sql`.

   > **Si ya tenías la base de datos de la primera versión**, aplica solo la segunda migración. Convierte los tipos de grupo antiguos, crea proveedores, márgenes, costes e historial, y toma los precios existentes como coste (margen 0). Después entra en **Admin → Márgenes** y pulsa «Guardar márgenes y recalcular precios» para aplicar el 5 % / 150 €.
3. (Opcional) Carga los datos de demostración ejecutando `supabase/seed.sql` en el *SQL Editor* (o `npx supabase db reset` en local, que aplica migraciones + seed).
4. En *Project Settings → API* copia la URL y la clave publicable a `.env.local`.
5. En *Authentication → Providers* deja activado Email. Para un panel interno se recomienda **desactivar el registro público** (*Allow new users to sign up*) y crear los usuarios desde el dashboard.

---

## Crear el primer administrador

1. En Supabase, *Authentication → Users → Add user*, crea el usuario con email y contraseña. El trigger `handle_new_user` le crea un perfil con rol `public`.
2. En el *SQL Editor* promuévelo a administrador:
   ```sql
   update public.profiles
   set role = 'admin'
   where id = (select id from auth.users where email = 'tu-email@ejemplo.com');
   ```
3. Entra en `/admin/login`.

Un usuario no puede cambiar su propio rol: las políticas RLS sobre `profiles` lo impiden; solo un administrador (o el SQL Editor) puede hacerlo.

---

## Despliegue en Vercel

1. Sube el repositorio a GitHub/GitLab e impórtalo en Vercel (framework detectado: Next.js).
2. Configura las variables de entorno en *Settings → Environment Variables* (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`, y opcionalmente `OPENAI_API_KEY`). **No** definas las variables `DEMO_*` en producción.
3. En Supabase, *Authentication → URL Configuration*, añade el dominio de Vercel como *Site URL*.
4. Despliega. Recomendado: un proyecto Supabase distinto para *preview* y para producción.

---

## Arquitectura y módulos

```
src/
├── app/
│   ├── (site)/                 Web pública: home, /viajes, /viajes/[slug], /resultados,
│   │                           /comparar, /como-funciona, /contacto, /solicitar-presupuesto,
│   │                           /privacidad, /aviso-legal
│   ├── admin/                  /admin/login y panel protegido: (panel)/, viajes, destinos, solicitudes
│   │   └── actions.ts          Server Actions del panel (siempre comprueban rol en servidor)
│   └── actions/inquiry.ts      Server Action pública de solicitudes (rate limit + honeypot)
├── components/                 ui/ (primitivas), layout/, search/, trips/, forms/, admin/, marketing/
├── config/search.ts            Pesos y tolerancias del scoring (configurables)
├── lib/
│   ├── domain/                 Constantes, tipos y esquemas Zod (fuente única de validación)
│   ├── search/                 Puntuación explicable, ranking, filtros de catálogo, parámetros URL
│   ├── pricing/                Motor de tarifas (temporada, nº participantes, suplementos)
│   ├── ai/                     Intérprete heurístico, cliente OpenAI, orquestación y validación
│   ├── data/                   Repositorio: SupabaseRepository | DemoRepository + datos semilla
│   ├── services/               Casos de uso (solicitudes, administración) independientes de Next
│   ├── auth/                   Sesión (Supabase o cookie demo firmada), requireAdmin/assertAdmin
│   ├── supabase/server.ts      Cliente Supabase de servidor (@supabase/ssr)
│   ├── env.ts, rate-limit.ts, utils.ts
└── proxy.ts                    (antes "middleware") refresca la sesión y protege /admin
supabase/
├── migrations/                 Esquema, índices, restricciones, RLS y función admin_save_trip
├── seed.sql                    Datos demo (generado con npm run db:seed-sql)
└── tests/                      Tests SQL de RLS
```

**Decisiones técnicas destacadas**

- **Patrón repositorio.** Toda la app habla con la interfaz `TripRepository`. Con Supabase configurado se usa `SupabaseRepository` (cliente ligado a la sesión → RLS siempre activo); sin él, `DemoRepository`. *Alternativa descartada:* consultas Supabase directas en las páginas, más acopladas y sin modo demo.
- **Servicios puros** (`lib/services`) reciben usuario y repositorio como parámetros: se testean sin Next ni base de datos.
- **Búsqueda en servidor y en memoria** sobre los viajes publicados (decenas/cientos). Simple, explicable y sin dependencias. *Alternativa a futuro:* pre-filtrado SQL + `pgvector` cuando el catálogo crezca a miles de viajes.
- **Guardado transaccional de viajes** mediante la función SQL `admin_save_trip(jsonb)` (SECURITY INVOKER, respeta RLS): un viaje y todos sus hijos (actividades, alojamientos, transportes, servicios, tarifas) se guardan o fallan juntos.
- **Cache Components / PPR**: la estructura de cada página se sirve estática y los datos (siempre frescos, `connection()`) se transmiten en streaming dentro de `<Suspense>`.
- **Formularios GET** para la búsqueda: las URLs de resultados se pueden compartir y guardar.

---

## Estructura de la base de datos

Definida en `supabase/migrations/20261213000000_init.sql` y ampliada en `20261214000000_providers_offers_margins.sql` (proveedores, ofertas y márgenes).

| Tabla | Contenido | Notas |
| --- | --- | --- |
| `profiles` | Rol (`admin`/`public`) y nombre por usuario de `auth.users` | Creado por trigger al registrarse |
| `providers` | Proveedores: tipo, integración (manual/feed/api), estado del acuerdo, contacto, `is_demo` | Solo administradores |
| `categories` | 9 categorías (cultura, ocio, aventura…) | |
| `destinations` | País, ciudad, zona (p. ej. Andalucía), región, imágenes | Único por país+ciudad |
| `trips` | Viaje: textos, duración, mín./máx. participantes, tipos de grupo, intereses, temporadas, ciudades de salida, itinerario (jsonb), incluye/no incluye, condiciones, `publication_status`, `data_status` (demo/pending/verified), `source_type` (own/third_party) + `provider_id` | Índices GIN en arrays; checks de rangos; terceros requieren proveedor |
| `activities`, `accommodations`, `transports`, `services` | Hijos del viaje con `position` | `on delete cascade` |
| `trips` (oferta) | Además: `external_ref`, `meal_plan`, `accommodation_level`, `availability_status`, `available_places`, `price_checked_at` | Único (`provider_id`, `external_ref`) |
| `pricing_rules` | **Precio final** por persona según temporada, participantes y vigencia; `supplements` jsonb ya con margen | Lectura pública si la oferta está publicada |
| `pricing_rule_costs` | Coste de origen del proveedor, suplementos de coste y margen aplicado por tarifa | Solo administradores |
| `margin_settings` | Porcentaje y máximo por persona (fila única, 5 % / 150 €) | Solo administradores |
| `offer_price_history` | Historial: coste, margen, precio final, motivo y fecha de consulta | Solo administradores |
| `inquiries` | Solicitudes: contacto, grupo, fechas, presupuesto, viaje de interés, estado, notas internas | `privacy_accepted` debe ser `true` |

**RLS (resumen)**

- Anónimos y usuarios: leen solo viajes **publicados** y sus hijos, categorías y destinos; pueden **insertar** solicitudes únicamente en estado `new` y sin notas internas; no pueden leerlas.
- Administradores (`is_admin()`, SECURITY DEFINER): lectura/escritura completa.
- `profiles`: cada usuario ve el suyo y no puede elevar su rol.

---

## Búsqueda, puntuación y tarifas

**Criterios** (`searchCriteriaSchema`): tipo de grupo, participantes, ciudad de salida, destino (ciudad, país o zona como «Andalucía») o región, fechas de salida y regreso, mes o temporada, duración, presupuesto máximo por persona, nivel de alojamiento, transporte, régimen de comidas, actividades, intereses, necesidades especiales y palabras clave.

**Puntuación explicable** (`lib/search/scoring.ts`, pesos en `src/config/search.ts`): destino, intereses, presupuesto, tipo de grupo, participantes, duración, temporada, salida, alojamiento, transporte, régimen, actividades, disponibilidad y palabras clave. La nota se normaliza solo sobre los criterios indicados, y cada oferta muestra el desglose («¿Por qué esta oferta?»). Los criterios **duros** separan los resultados **exactos** de las **alternativas**, que se muestran con sus diferencias. Si se pide un destino concreto, las ofertas de otro destino pasan a alternativas. Las ofertas sin plazas no se proponen.

**Tarifas** (`lib/pricing/pricing.ts`): se elige la regla vigente para las fechas, temporada y nº de participantes; los suplementos obligatorios por persona ya están dentro del precio final; los obligatorios por grupo se suman y los opcionales se listan aparte. Si no hay tarifa vigente, se muestra **«Consultar»** con el motivo. Margen: ver [docs/proveedores.md](docs/proveedores.md#márgenes).

---

## Integración con IA

Flujo (`lib/ai/interpret.ts`), siempre en servidor (Server Component de `/resultados`):

1. El texto libre (8–1000 caracteres) se envía a OpenAI con un *system prompt* que solo permite **extraer** datos y trata el texto del usuario como datos, no como instrucciones.
2. La respuesta usa *structured outputs* (JSON Schema estricto) y se valida otra vez con **Zod**.
3. **Anclaje anti-alucinación** (`groundNumbers`): cualquier número (participantes, días, presupuesto) que no aparezca en el texto del usuario se descarta.
4. Se detectan los datos que faltan y se generan hasta 3 preguntas de aclaración.
5. Los criterios se pasan al buscador estructurado, que consulta **solo** la base de datos.

**La IA nunca decide qué viajes existen ni genera precios, disponibilidad, servicios o condiciones.**

**Sin clave o si OpenAI falla** (timeout 12 s, error HTTP, respuesta inválida), se usa automáticamente el **intérprete heurístico** en español (`heuristic-parser.ts`), que entiende números escritos, presupuestos «en total», temporadas, meses, tipos de grupo, intereses, ciudades de salida y destinos del catálogo. La interfaz indica qué intérprete se ha usado.

Para cambiar de modelo basta `OPENAI_MODEL`. El coste por búsqueda es una única llamada corta.

---

## Seguridad

- **Secretos**: solo en variables de entorno; `.env*` ignorado (salvo `.env.example`, sin valores). La clave de OpenAI se lee en módulos `server-only`.
- **Autorización en tres capas**: `proxy.ts` (redirige sin sesión), `requireAdmin`/`assertAdmin` en cada página y Server Action del panel, y **RLS** en la base de datos.
- **Validación en servidor** con Zod de todas las entradas (formularios, acciones, parámetros de URL, respuestas de IA); limpieza de caracteres de control; UUID validados.
- **Anti-abuso**: honeypot y rate limiting en solicitudes (5/10 min por IP) y en el login (10/15 min).
- **Sesión demo**: cookie `httpOnly`, `sameSite=lax`, `secure` en producción, firmada con HMAC-SHA256 y caducidad de 8 h; comparación en tiempo constante.
- **Cabeceras**: `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`; `/admin` con `noindex`.
- **Minimización de datos**: la solicitud pide solo lo necesario (nombre, email, datos del grupo); teléfono y organización son opcionales; las notas internas no son accesibles públicamente.
- **Errores**: los mensajes al usuario son genéricos; los detalles solo se registran en servidor.

---

## Tests

```bash
npm test
```
Vitest (53 tests): motor de tarifas, puntuación y ranking, filtros del catálogo, interpretación (heurística y OpenAI simulado: éxito, esquema inválido, error HTTP y de red), anclaje de números, validación y creación de solicitudes, honeypot, permisos de administración y token de sesión demo.

```bash
npm run build && npm run test:e2e
```
Playwright (25 tests, modo demo sin IA): navegación principal, accesibilidad básica (un `h1`, `alt` en imágenes, campos etiquetados), búsqueda en lenguaje natural y estructurada, aclaraciones, alternativas, catálogo y estado vacío, ficha completa, viaje sin tarifas («Consultar»), comparador, envío y validación de solicitudes, precarga del presupuesto, responsive móvil sin desbordamiento, protección de `/admin`, cookie falsificada, login, cambio de estado de solicitudes, publicar/despublicar y alta de un viaje.

```bash
npm run test:db
```
Crea una base de datos temporal en un PostgreSQL local (`PGHOST`, `PGUSER`…), aplica stubs de Supabase, la migración y el seed, y comprueba las políticas RLS para anónimo, usuario y administrador.

---

## Datos de demostración

`src/lib/data/seed/` contiene 8 **proveedores ficticios** (marcados «(DEMO)», `is_demo = true`) y 32 ofertas coherentes (España, Europa, África, América y Asia) con itinerario, actividades, alojamiento, transporte, servicios y tarifas por temporada/tamaño de grupo. Todas están marcadas `data_status = 'demo'`, llevan la etiqueta **DEMO** visible y un aviso en la ficha. Los importes de las semillas son **costes** ficticios; el precio final se calcula con el margen por defecto. Los IDs son deterministas, así que `supabase/seed.sql` es reproducible (`npm run db:seed-sql`). Las imágenes provienen de Unsplash (licencia Unsplash) por URL.

Antes de lanzar en producción: borra o despublica los viajes demo y carga datos verificados (`data_status = 'verified'`).

---

## Limitaciones conocidas y siguientes pasos

- **Imágenes**: las URLs de Unsplash no se han podido verificar desde el entorno de desarrollo (red restringida); si alguna falla, el componente muestra un marcador de posición. Recomendado: subir imágenes propias a Supabase Storage.
- **Rate limiting en memoria**: válido para una instancia; en Vercel con varias instancias conviene Upstash Redis o similar.
- **404 en streaming**: con Cache Components, una ficha inexistente muestra la página «no encontrada» con `noindex`, pero el código HTTP es 200 (limitación documentada de Next.js al llamar a `notFound()` dentro de `<Suspense>`).
- **Sin JavaScript** los formularios funcionan (GET), pero los resultados transmitidos en streaming requieren JS para mostrarse.
- **Textos legales** (`/privacidad`, `/aviso-legal`) son provisionales y deben revisarse con un asesor.
- **Notificaciones**: las solicitudes no envían email todavía (siguiente paso: Resend/Postmark desde una Server Action o un webhook de base de datos).
- **Búsqueda semántica**: preparada la arquitectura; añadir embeddings con `pgvector` cuando el catálogo lo justifique.
- **Proveedores**: no hay ningún proveedor real conectado. Los 8 proveedores y sus ofertas son ficticios. La importación de feed JSON funciona; la integración por API está preparada pero sin adaptadores (hace falta un acuerdo y credenciales oficiales de cada proveedor).
- **Disponibilidad**: la disponibilidad y el precio son los de la última consulta al proveedor (`price_checked_at`); no se consultan en tiempo real. **Admin → Vigencias** avisa de tarifas caducadas y precios con más de 30 días.
- **Modo demo**: los cambios del panel (ofertas, márgenes, importaciones) se guardan en memoria y se pierden al reiniciar el servidor; con Supabase son persistentes.
- Fuera del alcance de esta fase: pagos, reservas y contratación.
