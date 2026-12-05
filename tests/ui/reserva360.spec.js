// Pruebas UI E2E de Reserva360 (flujos críticos del usuario).
// Datos controlados: cada prueba parte de R101/R102 disponibles y R103 no
// disponible (fixture resetData). Sin esperas fijas: las aserciones
// web-first de Playwright esperan automáticamente al estado esperado.
const { test, expect } = require("./fixtures");

test.describe("UI-01 Carga inicial", () => {
  test("muestra los servicios operativos y las 3 habitaciones con su disponibilidad", async ({ reserva360 }) => {
    await reserva360.goto();

    await expect(reserva360.systemStatus).toHaveText("Servicios operativos");
    await expect(reserva360.roomCards).toHaveCount(3);
    await expect(reserva360.roomCard("R101")).toContainText("Suite Andina");
    await expect(reserva360.roomCard("R101").getByText("Disponible", { exact: true })).toBeVisible();
    await expect(reserva360.roomCard("R102").getByText("Disponible", { exact: true })).toBeVisible();
    await expect(reserva360.bookingList).toHaveText("Todavía no hay reservas.");
  });
});

test.describe("UI-02 Habitación no disponible", () => {
  test("R103 se muestra como no disponible y no puede seleccionarse para reservar", async ({ reserva360 }) => {
    await reserva360.goto();

    await expect(reserva360.roomCard("R103").getByText("No disponible", { exact: true })).toBeVisible();
    await expect(reserva360.roomOptions()).toHaveText([
      "Selecciona una habitación",
      "R101 – Suite Andina",
      "R102 – Habitación Ejecutiva"
    ]);
    await expect(reserva360.roomSelect.locator('option[value="R103"]')).toHaveCount(0);
  });
});

test.describe("UI-03 Reserva válida", () => {
  test("el usuario completa una reserva y recibe la confirmación", async ({ reserva360 }) => {
    await reserva360.goto();

    await reserva360.book({ customerName: "Ana Pérez", roomId: "R101", nights: 3 });

    await expect(reserva360.message).toHaveText("Reserva B0001 confirmada correctamente.");
    // El formulario queda listo para una nueva reserva.
    await expect(reserva360.customerName).toHaveValue("");
    await expect(reserva360.nights).toHaveValue("2");
  });
});

test.describe("UI-04 Validación de datos inválidos o incompletos", () => {
  test("con campos obligatorios vacíos el formulario no se envía y el navegador indica qué falta", async ({ page, reserva360 }) => {
    const bookingRequests = [];
    page.on("request", req => {
      if (req.method() === "POST" && req.url().includes("/api/bookings")) bookingRequests.push(req.url());
    });
    await reserva360.goto();
    await expect(reserva360.roomOptions()).toHaveCount(3);

    await reserva360.submit.click();

    await expect(reserva360.customerName).toHaveJSProperty("validity.valueMissing", true);
    expect(await reserva360.customerName.evaluate(el => el.validationMessage)).not.toBe("");
    await expect(reserva360.message).toHaveText("");
    expect(bookingRequests).toHaveLength(0);
  });

  test("sin habitación seleccionada el formulario no se envía", async ({ reserva360 }) => {
    await reserva360.goto();
    await expect(reserva360.roomOptions()).toHaveCount(3);

    await reserva360.book({ customerName: "Ana Pérez" });

    await expect(reserva360.roomSelect).toHaveJSProperty("validity.valueMissing", true);
    await expect(reserva360.message).toHaveText("");
  });

  test("noches fuera de rango (31) es rechazado por el formulario", async ({ reserva360 }) => {
    await reserva360.goto();

    await reserva360.book({ customerName: "Ana Pérez", roomId: "R101", nights: 31 });

    await expect(reserva360.nights).toHaveJSProperty("validity.rangeOverflow", true);
    await expect(reserva360.message).toHaveText("");
  });

  test("un nombre de solo espacios supera el formulario y se muestra el mensaje de validación de la API", async ({ reserva360 }) => {
    // Evidencia de DEF-04: la regla del formulario (minlength) y la de la API
    // (no vacío tras trim) difieren; el usuario recibe el rechazo del servidor.
    await reserva360.goto();

    await reserva360.book({ customerName: "   ", roomId: "R101", nights: 2 });

    await expect(reserva360.message).toHaveText("customerName, roomId y nights (1-30) son obligatorios");
    await expect(reserva360.bookingList).toHaveText("Todavía no hay reservas.");
  });
});

test.describe("UI-05 Estado tras confirmar una reserva", () => {
  test("la habitación deja de estar disponible y la reserva aparece en el listado", async ({ reserva360 }) => {
    await reserva360.goto();

    await reserva360.book({ customerName: "Ana Pérez", roomId: "R101", nights: 2 });
    await expect(reserva360.message).toHaveText("Reserva B0001 confirmada correctamente.");

    await expect(reserva360.roomCard("R101").getByText("No disponible", { exact: true })).toBeVisible();
    await expect(reserva360.roomOptions()).toHaveText(["Selecciona una habitación", "R102 – Habitación Ejecutiva"]);
    await expect(reserva360.bookingList).toHaveText("B0001 · Ana Pérez · R101 · 2 noches · CONFIRMED");
  });

  test("el estado persiste al recargar la página (proviene de los servicios, no del navegador)", async ({ page, reserva360 }) => {
    await reserva360.goto();
    await reserva360.book({ customerName: "Ana Pérez", roomId: "R102", nights: 1 });
    await expect(reserva360.message).toHaveText("Reserva B0001 confirmada correctamente.");

    await page.reload();

    await expect(reserva360.roomCard("R102").getByText("No disponible", { exact: true })).toBeVisible();
    await expect(reserva360.bookingList).toContainText("B0001 · Ana Pérez · R102");
  });
});

test.describe("UI-06 Servicio no disponible", () => {
  test("si Inventory no responde, la pantalla informa que el servicio no está disponible", async ({ page, reserva360 }) => {
    // Simula la respuesta del gateway cuando un servicio está caído.
    await page.route("**/api/inventory/rooms", route => route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: "UPSTREAM_UNAVAILABLE", message: "Servicio temporalmente no disponible" } })
    }));

    await reserva360.goto();

    await expect(reserva360.systemStatus).toHaveText("Servicio no disponible");
    await expect(reserva360.message).toHaveText("Servicio temporalmente no disponible");
  });

  test("si la reserva falla por indisponibilidad de Inventory, se informa al usuario y no se registra", async ({ page, reserva360 }) => {
    await page.route("**/api/bookings/bookings", route => {
      if (route.request().method() !== "POST") return route.continue();
      return route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "INVENTORY_SERVICE_UNAVAILABLE", message: "No fue posible comunicarse con Inventario" } })
      });
    });
    await reserva360.goto();

    await reserva360.book({ customerName: "Ana Pérez", roomId: "R101", nights: 2 });

    await expect(reserva360.message).toHaveText("No fue posible comunicarse con Inventario");
    await expect(reserva360.bookingList).toHaveText("Todavía no hay reservas.");
    // La habitación sigue disponible para seleccionar.
    await expect(reserva360.roomSelect.locator('option[value="R101"]')).toHaveCount(1);
  });
});

test.describe("UI-07 Seguridad: contenido HTML en datos del usuario", () => {
  // DEF-05: el listado inserta customerName con innerHTML sin escapar.
  // test.fail documenta el defecto: se espera que esta prueba falle mientras
  // el defecto exista; si pasa (defecto corregido), Playwright lo señalará.
  test.fail("[DEF-05] un nombre con HTML/JS se muestra como texto y no se ejecuta", async ({ page, reserva360 }) => {
    const payload = '<img src="x" onerror="window.__xss = true">';
    await reserva360.goto();

    await reserva360.book({ customerName: payload, roomId: "R101", nights: 2 });
    await expect(reserva360.message).toHaveText("Reserva B0001 confirmada correctamente.");

    // Determinista: si el HTML se interpretó, existe un <img> en el listado.
    await expect(reserva360.bookingList.locator("img")).toHaveCount(0);
    await expect(reserva360.bookingList).toContainText(payload);
    expect(await page.evaluate(() => window.__xss === true)).toBe(false);
  });
});
