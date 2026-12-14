import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, password = "e2e-password-123", expectSuccess = true) {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill("admin@e2e.test");
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  if (expectSuccess) await expect(page.getByRole("heading", { name: "Resumen" })).toBeVisible();
}

test.describe("panel administrativo", () => {
  test("rutas protegidas redirigen al login", async ({ page }) => {
    for (const path of ["/admin", "/admin/viajes", "/admin/solicitudes", "/admin/viajes/nuevo"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/admin\/login$/);
    }
  });

  test("una cookie de sesión falsificada no da acceso", async ({ page, context }) => {
    await context.addCookies([{ name: "tc_demo_admin", value: "forged.token", url: "http://localhost:3100" }]);
    await page.goto("/admin/viajes");
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("rechaza credenciales incorrectas", async ({ page }) => {
    await login(page, "wrong-password", false);
    await expect(page.getByText("Email o contraseña incorrectos")).toBeVisible();
  });

  test("login, estadísticas, solicitudes y estados", async ({ page }) => {
    await login(page);
    await expect(page.getByRole("heading", { name: "Resumen" })).toBeVisible();
    await expect(page.getByText("Ofertas publicadas")).toBeVisible();
    await expect(page.getByText("Margen vigente")).toBeVisible();

    await page.getByRole("navigation", { name: "Administración" }).getByRole("link", { name: "Solicitudes" }).click();
    const first = page.locator("li").filter({ has: page.getByRole("heading", { level: 2 }) }).first();
    await first.getByLabel("Estado").selectOption("contacted");
    await first.getByLabel("Notas internas").fill("Llamado por teléfono (e2e)");
    await first.getByRole("button", { name: "Guardar" }).click();
    await expect(first.getByText("Solicitud actualizada")).toBeVisible();
    await page.goto("/admin/solicitudes?estado=contacted");
    await expect(page.getByText("Llamado por teléfono (e2e)")).toBeVisible();
  });

  test("despublicar oculta el viaje al público y publicar lo restaura", async ({ page }) => {
    await login(page);
    await page.goto("/admin/viajes");
    const row = page.getByRole("row").filter({ hasText: "Salou y parque temático" });
    await row.getByRole("button", { name: "Despublicar: Salou y parque temático" }).click();
    await expect(row.getByText("Despublicado")).toBeVisible();
    await page.goto("/viajes/salou-parque-tematico");
    await expect(page.getByRole("heading", { name: "No encontramos esta página" })).toBeVisible();
    await page.goto("/admin/viajes");
    await page.getByRole("row").filter({ hasText: "Salou y parque temático" }).getByRole("button", { name: "Publicar: Salou y parque temático" }).click();
    await page.goto("/viajes/salou-parque-tematico");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Salou y parque temático");
  });

  test("crea una oferta con coste, aplica el margen y aparece en la web", async ({ page }) => {
    await login(page);
    await page.goto("/admin/viajes/nuevo");
    await page.getByRole("button", { name: "Guardar oferta" }).click();
    await expect(page.getByText("Revisa los campos marcados")).toBeVisible();

    await page.getByLabel("Nombre").fill("Toledo, ciudad de las tres culturas");
    await expect(page.getByLabel("Slug (URL)")).toHaveValue("toledo-ciudad-de-las-tres-culturas");
    await page.getByLabel("Descripción breve").fill("Escapada de un día ampliada a dos jornadas por Toledo.");
    await page.getByRole("textbox", { name: "Descripción", exact: true }).fill("Visitas guiadas a la catedral, sinagogas y el casco histórico de Toledo.");
    await page.getByLabel("Destino").selectOption({ label: "Madrid (España)" });
    await page.getByLabel("Días").fill("1");
    await page.getByLabel("Proveedor", { exact: true }).selectOption({ label: "Agencia Grupos Centro (DEMO)" });
    await page.getByRole("checkbox", { name: "Colegio o instituto" }).check();
    await page.getByRole("checkbox", { name: "Primavera" }).check();
    await page.getByLabel("Título del día 1").fill("Toledo monumental");
    await page.getByRole("button", { name: "Añadir tarifa" }).click();
    await page.getByLabel("Coste por persona (precio de origen)").fill("89");
    // Live preview: 89 € + 5 % = 93,45 €
    await expect(page.getByText(/precio final 93,45/)).toBeVisible();
    await page.getByLabel("Publicación").selectOption("published");
    await page.getByRole("button", { name: "Guardar oferta" }).click();
    await expect(page).toHaveURL(/\/admin\/viajes\/[0-9a-f-]{36}\?guardado=1$/);
    await expect(page.getByText("Oferta guardada").first()).toBeVisible();

    await page.goto("/viajes/toledo-ciudad-de-las-tres-culturas");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Toledo, ciudad de las tres culturas");
    await expect(page.getByText(/93,45/).first()).toBeVisible();
    // The provider cost never reaches the public page.
    await expect(page.getByText(/89,00|89 €/)).toHaveCount(0);
  });

  test("proveedores, márgenes, vigencias e historial", async ({ page }) => {
    await login(page);
    const nav = page.getByRole("navigation", { name: "Administración" });
    await nav.getByRole("link", { name: "Proveedores" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Proveedores");
    await page.getByRole("link", { name: "Mayorista Peninsular (DEMO)" }).click();
    await expect(page.getByRole("heading", { name: "Importar ofertas (feed autorizado)" })).toBeVisible();

    await nav.getByRole("link", { name: "Márgenes" }).click();
    const examples = page.getByRole("table");
    await expect(examples.getByRole("row").filter({ hasText: "4000" }).or(examples.getByRole("row").filter({ hasText: "4.000" }))).toContainText(/4\.?150/);
    await page.getByLabel("Porcentaje sobre el coste (%)").fill("6");
    await expect(examples.getByRole("row").filter({ hasText: /^\s*500/ }).first()).toContainText("530");
    await page.getByRole("button", { name: "Guardar márgenes y recalcular precios" }).click();
    await expect(page.getByText(/Margen guardado/)).toBeVisible();
    await page.getByLabel("Porcentaje sobre el coste (%)").fill("5");
    await page.getByRole("button", { name: "Guardar márgenes y recalcular precios" }).click();
    await expect(page.getByText(/Margen guardado/)).toBeVisible();

    await nav.getByRole("link", { name: "Vigencias" }).click();
    await expect(page.getByRole("heading", { name: "Tarifas caducadas" })).toBeVisible();
    await nav.getByRole("link", { name: "Historial de precios" }).click();
    await expect(page.getByText("Cambio de margen").first()).toBeVisible();
  });

  test("las acciones de servidor rechazan llamadas sin sesión", async ({ page, request }) => {
    // Without a session cookie the proxy blocks admin routes, and the
    // server re-checks the role before any write.
    const res = await request.post("/admin/viajes", { form: { id: "x", status: "archived" }, maxRedirects: 0 });
    expect([303, 307, 308]).toContain(res.status());
    await page.goto("/viajes/roma-clasica-bachillerato");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});
