# Proveedores, ofertas y márgenes

TripClass reúne ofertas de viajes para grupos de distintos proveedores (agencias, mayoristas, operadores turísticos, alojamientos, transporte, organizadores de actividades, guías y turismo activo) y las presenta con un **precio final** por persona.

## Canales autorizados

Solo se incorporan ofertas por canales autorizados por el proveedor:

| Integración | Cómo funciona | Estado en esta versión |
| --- | --- | --- |
| `manual` | El equipo carga la oferta en **Admin → Ofertas** a partir del presupuesto o tarifario del proveedor. | Operativo |
| `feed` | El proveedor envía su catálogo en JSON (`tripclass.offers.v1`) y se importa en **Admin → Proveedores → (proveedor)**. | Operativo |
| `api` | Un adaptador (`src/lib/providers/connectors.ts`) sincroniza la API oficial del proveedor. | Preparado, **sin adaptadores**: no hay ninguna API conectada |

No se hace scraping de webs de terceros ni se revenden ofertas sin acuerdo. La importación se **bloquea** si el proveedor no está activo o su acuerdo (`agreement_status`) no es «Acuerdo vigente».

Cada oferta guarda: proveedor, referencia del proveedor (`external_ref`), coste de origen por tarifa (`pricing_rule_costs`, solo admin), fecha de consulta del precio (`price_checked_at`), vigencia de cada tarifa, disponibilidad y plazas, servicios incluidos y excluidos, suplementos y condiciones.

## Formato de feed `tripclass.offers.v1`

```json
{
  "format": "tripclass.offers.v1",
  "generated_at": "2026-12-10T08:00:00Z",
  "offers": [
    {
      "external_ref": "PEN-001",
      "name": "Granada monumental en grupo",
      "short_description": "Tres días en Granada con Alhambra y Albaicín",
      "description": "Programa de tres días con visita guiada a la Alhambra…",
      "destination": { "city": "Granada", "country": "España" },
      "category": "culture",
      "interests": ["gastronomy"],
      "group_types": ["cultural", "seniors"],
      "duration_days": 3,
      "min_participants": 20,
      "max_participants": 50,
      "seasons": ["autumn", "spring"],
      "departure_cities": ["Madrid", "Soria"],
      "meal_plan": "half_board",
      "accommodation_level": "mid",
      "availability": { "status": "available", "places": 50 },
      "price_checked_at": "2026-12-10",
      "images": ["https://…"],
      "itinerary": [{ "title": "Llegada", "description": "…" }],
      "activities": [{ "name": "Visita guiada a la Alhambra", "description": null }],
      "accommodations": [{ "name": "Hotel céntrico 3*", "type": "hotel", "capacity": 60, "features": [] }],
      "transports": [{ "type": "bus", "origin": "Madrid", "destination": "Granada", "details": null }],
      "included": ["Seguro de viaje", "Guía local"],
      "excluded": ["Comidas no indicadas"],
      "conditions": "Cancelación gratuita hasta 30 días antes.",
      "tariffs": [
        {
          "season": "all",
          "participant_min": 20,
          "participant_max": 50,
          "cost_per_person": 300,
          "currency": "EUR",
          "supplements": [
            { "name": "Tasas turísticas", "amount": 6, "per": "person", "optional": false },
            { "name": "Habitación individual", "amount": 60, "per": "person", "optional": true }
          ],
          "valid_from": "2026-09-01",
          "valid_until": "2027-06-30",
          "conditions": null
        }
      ]
    }
  ]
}
```

Reglas:

- Valores de los vocabularios (`category`, `group_types`, `meal_plan`, `accommodation_level`, `availability.status`, tipos de alojamiento y transporte) en `src/lib/domain/constants.ts`.
- `destination` debe existir en **Admin → Destinos** (se compara ciudad y país, sin tildes ni mayúsculas).
- Todos los importes son **costes** del proveedor en euros; TripClass calcula el precio final.
- Máximo 1 MB y 500 ofertas por importación. Las ofertas con errores se informan una a una y no impiden importar las demás.
- Una oferta nueva entra como **borrador** con datos «pendientes de verificar»; hay que revisarla y publicarla. Si `external_ref` ya existe para ese proveedor, se actualiza (manteniendo su estado de publicación).

## Márgenes

```
precio final = coste + mín(porcentaje × coste, máximo por persona)
```

Por defecto 5 % con un máximo de 150 € por persona (500 → 525, 1 000 → 1 050, 1 500 → 1 575, 4 000 → 4 150). Se configura en **Admin → Márgenes**; al guardar se recalculan todas las tarifas desde su coste.

- El margen se aplica al **coste completo por persona**: precio base + suplementos **obligatorios por persona**, que se integran en el precio final (el cliente no ve un precio incompleto).
- Suplementos opcionales por persona: se muestra la diferencia de precio final que suponen.
- Suplementos de grupo: se suman con el margen proporcional que quede hasta el máximo por persona.
- El coste y el margen solo están en `pricing_rule_costs` y `margin_settings` (RLS: solo administradores). La web pública recibe únicamente precios finales.
- Cada alta, cambio de coste, importación o cambio de margen se registra en `offer_price_history` (**Admin → Historial de precios**).

## Añadir un adaptador de API

1. Firmar el acuerdo y obtener credenciales oficiales del proveedor (guardarlas como variables de entorno del servidor, nunca en el repositorio).
2. Implementar `ApiAdapter` (`fetchOffers()` que devuelva ofertas con la forma del feed) y registrarlo en `API_ADAPTERS` con el id del proveedor.
3. Reutilizar `importProviderOffers` para validar, aplicar el margen y guardar el historial.
