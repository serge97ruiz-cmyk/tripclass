import { expect, test } from "@playwright/test";

const REFERENCE =
  "Somos 50 alumnos de Bachillerato de Soria. Queremos viajar cinco días por Europa en primavera, combinando cultura y ocio, con un presupuesto máximo de 650 euros por persona.";

test.describe("navegación principal", () => {
  test("la home muestra eslogan, buscador y secciones", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Tu grupo. Vuestro viaje.");
    await expect(page.getByLabel("Cuéntanos qué viaje estáis buscando")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Destinos destacados" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /¿Qué tipo de viaje buscáis/ })).toBeVisible();
  });

  for (const [link, heading] of [
    ["Ofertas", "Todas las ofertas"],
    ["Cómo funciona", /Buscar un viaje de grupo/],
    ["Contacto", "Contacto"],
    ["Solicitar presupuesto", "Solicitar presupuesto"],
  ] as const) {
    test(`navega a ${link}`, async ({ page }) => {
      await page.goto("/");
      await page.getByRole("navigation", { name: "Principal", exact: true }).getByRole("link", { name: link }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    });
  }

  test("cada página tiene un único h1 y las imágenes texto alternativo", async ({ page }) => {
    for (const path of ["/", "/viajes", "/viajes/roma-clasica-bachillerato", "/como-funciona", "/contacto", "/solicitar-presupuesto", "/resultados?group_type=school"]) {
      await page.goto(path);
      await expect(page.locator("h1"), path).toHaveCount(1);
      const missingAlt = await page.locator("img:not([alt])").count();
      expect(missingAlt, `${path} imágenes sin alt`).toBe(0);
      const unlabeled = await page.evaluate(() =>
        [...document.querySelectorAll("input:not([type=hidden]):not([tabindex='-1']), select, textarea")].filter((el) => {
          const id = el.getAttribute("id");
          return !el.getAttribute("aria-label") && !(id && document.querySelector(`label[for="${id}"]`)) && !el.closest("label");
        }).length,
      );
      expect(unlabeled, `${path} campos sin etiqueta`).toBe(0);
    }
  });
});

test.describe("buscador", () => {
  test("lenguaje natural sin IA configurada interpreta la petición y muestra viajes del catálogo", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Cuéntanos qué viaje estáis buscando").fill(REFERENCE);
    await page.getByRole("button", { name: "Buscar ofertas" }).first().click();
    await expect(page).toHaveURL(/\/resultados\?q=/);
    const box = page.getByRole("region", { name: "Esto es lo que hemos entendido" });
    await expect(box).toContainText("Interpretación automática");
    for (const chip of ["Colegio o instituto", "50 participantes", "Salida: Soria", "Destino: Europa", "5 días", "Primavera"]) {
      await expect(box.getByText(chip, { exact: true })).toBeVisible();
    }
    const cards = page.locator("article");
    await expect(cards.first()).toContainText("de adecuación");
    await expect(page.getByRole("link", { name: "Roma clásica para Bachillerato" })).toBeVisible();
    // Explanations are available
    await cards.first().getByText("¿Por qué esta oferta?").click();
    await expect(cards.first().getByText("Destino:")).toBeVisible();
  });

  test("entiende el ejemplo de la asociación cultural y prioriza ofertas en Andalucía", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Asociación a Andalucía" }).click();
    await page.getByRole("button", { name: "Buscar ofertas" }).first().click();
    const box = page.getByRole("region", { name: "Esto es lo que hemos entendido" });
    for (const chip of ["Asociación cultural", "35 participantes", "Salida: Soria", "Destino: Andalucía", "3 días", "En octubre", "Hasta 400 €/persona", "Actividades: visitas guiadas"]) {
      await expect(box.getByText(chip, { exact: true })).toBeVisible();
    }
    const first = page.locator("article").first();
    await expect(first).toContainText("Sevilla y Córdoba");
    await expect(first).toContainText("391,65");
    await expect(first).toContainText("Gastos obligatorios incluidos");
  });

  test("pide aclaraciones cuando faltan datos", async ({ page }) => {
    await page.goto(`/resultados?q=${encodeURIComponent("Queremos un viaje de aventura para nuestro club")}`);
    await expect(page.getByText("Para afinar los resultados, nos ayudaría saber:")).toBeVisible();
    await expect(page.getByText("¿Cuántas personas viajaríais aproximadamente?")).toBeVisible();
  });

  test("búsqueda estructurada con filtros y ordenación por precio", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("tab", { name: "Búsqueda por filtros" }).click();
    const panel = page.getByRole("tabpanel");
    await panel.getByLabel("Tipo de grupo").selectOption("school");
    await panel.getByLabel("Zona de destino").selectOption("spain");
    await panel.getByLabel("Presupuesto máx. por persona (€)").fill("400");
    await panel.getByText("Aventura y naturaleza").click();
    await panel.getByRole("button", { name: "Buscar ofertas" }).click();
    await expect(page).toHaveURL(/group_type=school/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Colegio o instituto");
    await expect(page.getByRole("link", { name: "Pirineo multiaventura" })).toBeVisible();
    await page.getByLabel("Ordenar").selectOption("price_asc");
    await expect(page).toHaveURL(/sort=price_asc/);
  });

  test("sin resultados exactos ofrece alternativas con diferencias", async ({ page }) => {
    await page.goto("/resultados?destination=Roma&budget_max=200");
    await expect(page.getByText("No hemos encontrado ofertas que cumplan todos los criterios")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Alternativas próximas" })).toBeVisible();
  });

  test("el catálogo filtra y muestra estado vacío", async ({ page }) => {
    await page.goto("/viajes?category=music");
    await expect(page.locator("article").first()).toContainText(/Música|música/);
    await page.goto("/viajes?q=zzzzzz");
    await expect(page.getByText("No hay ofertas con estos filtros")).toBeVisible();
  });

  // Without JavaScript the forms still submit (plain GET); the streamed
  // results need JS to be revealed (React streaming), see README.
  test("el formulario de búsqueda envía sin JavaScript", async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto("/");
    await page.getByLabel("Cuéntanos qué viaje estáis buscando").fill("40 alumnos de Valladolid, 4 días de naturaleza en primavera");
    await page.getByRole("button", { name: "Buscar ofertas" }).first().click();
    await expect(page).toHaveURL(/\/resultados\?q=40\+alumnos/);
    await ctx.close();
  });
});

test.describe("ficha, comparador y solicitudes", () => {
  test("la ficha muestra itinerario, servicios, tarifas y aviso DEMO", async ({ page }) => {
    await page.goto("/viajes/roma-clasica-bachillerato");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Roma clásica para Bachillerato");
    await expect(page.getByText("Oferta de demostración")).toBeVisible();
    for (const h of ["Itinerario", "Actividades", "Alojamiento", "Transporte", "Incluye", "No incluye", "Tarifas y suplementos", "Condiciones"]) {
      await expect(page.getByRole("heading", { name: h, exact: true })).toBeVisible();
    }
    await expect(page.getByRole("table", { name: "Precio final por persona según tamaño de grupo" })).toBeVisible();
  });

  test("viaje sin tarifas muestra «Consultar» y nunca un precio", async ({ page }) => {
    await page.goto("/viajes/japon-cultura-y-tecnologia");
    await expect(page.getByText("Consultar").first()).toBeVisible();
    await expect(page.getByText("Tarifas pendientes de publicar").first()).toBeVisible();
  });

  test("compara dos viajes", async ({ page }) => {
    await page.goto("/viajes?region=europe");
    const cards = page.locator("article");
    await cards.nth(0).getByRole("button", { name: "Comparar" }).click();
    await cards.nth(1).getByRole("button", { name: "Comparar" }).click();
    const bar = page.getByRole("region", { name: "Ofertas seleccionadas para comparar" });
    await expect(bar).toContainText("Comparar (2/3)");
    await bar.getByRole("link", { name: "Comparar ahora" }).click();
    await expect(page.getByRole("table", { name: "Comparación de ofertas" })).toBeVisible();
    await expect(page.getByRole("rowheader", { name: "Precio final" })).toBeVisible();
    await page.getByRole("button", { name: "Vaciar" }).click();
    await expect(bar).toBeHidden();
  });

  test("valida y envía una solicitud de presupuesto desde la ficha", async ({ page }) => {
    await page.goto("/viajes/pirineo-multiaventura");
    const form = page.locator("#solicitud");
    await form.getByRole("button", { name: "Solicitar presupuesto" }).click();
    await expect(form.getByText("Revisa los campos marcados")).toBeVisible();
    await expect(form.getByText("Indica tu nombre")).toBeVisible();
    await expect(form.getByText("Debes aceptar la política de privacidad")).toBeVisible();
    await form.getByLabel("Nombre y apellidos").fill("Prueba E2E");
    await form.getByLabel("Email").fill("e2e@example.com");
    await form.getByLabel("Número de participantes").fill("45");
    await form.getByRole("checkbox").check();
    await form.getByRole("button", { name: "Solicitar presupuesto" }).click();
    await expect(form.getByText("Solicitud enviada", { exact: true })).toBeVisible();
  });

  test("el formulario de presupuesto se precarga desde los resultados", async ({ page }) => {
    await page.goto("/solicitar-presupuesto?group_type=corporate&participants=30&budget_max=500&viaje=valencia-team-building-mediterraneo");
    await expect(page.getByText("Oferta de interés:")).toContainText("Valencia");
    await expect(page.getByLabel("Número de participantes")).toHaveValue("30");
    await expect(page.getByLabel("Presupuesto por persona (€)")).toHaveValue("500");
  });
});

test.describe("responsive", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("móvil: menú, sin desbordamiento horizontal", async ({ page }) => {
    for (const path of ["/", "/viajes", "/viajes/roma-clasica-bachillerato", "/resultados?group_type=friends"]) {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, path).toBeLessThanOrEqual(1);
    }
    await page.goto("/");
    await page.getByLabel("Abrir menú").click();
    await page.getByRole("navigation", { name: "Principal móvil" }).getByRole("link", { name: "Ofertas" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Todas las ofertas");
  });
});
