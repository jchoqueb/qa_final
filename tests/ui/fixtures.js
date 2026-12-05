// Fixtures compartidas de las pruebas UI.
// - resetData (automática): restablece los datos iniciales antes de cada
//   prueba, de modo que ninguna depende del orden de ejecución.
// - reserva360: Page Object con los selectores y acciones de la pantalla.
const base = require("@playwright/test");

class Reserva360Page {
  constructor(page) {
    this.page = page;
    // Selectores accesibles: rol y etiqueta visibles para el usuario.
    this.systemStatus = page.locator("#system-status");
    this.roomCards = page.getByRole("article");
    this.customerName = page.getByLabel("Nombre del huésped");
    this.roomSelect = page.getByLabel("Habitación");
    this.nights = page.getByLabel("Noches");
    this.submit = page.getByRole("button", { name: "Confirmar reserva" });
    this.message = page.getByRole("status");
    this.bookingList = page.locator("#booking-list");
  }

  async goto() {
    await this.page.goto("/");
  }

  roomCard(roomId) {
    return this.roomCards.filter({ hasText: roomId });
  }

  roomOptions() {
    return this.roomSelect.locator("option");
  }

  async book({ customerName, roomId, nights }) {
    await this.customerName.fill(customerName);
    if (roomId) await this.roomSelect.selectOption(roomId);
    if (nights !== undefined) await this.nights.fill(String(nights));
    await this.submit.click();
  }
}

const test = base.test.extend({
  resetData: [async ({ request }, use) => {
    for (const url of [process.env.UI_INVENTORY_URL, process.env.UI_BOOKING_URL]) {
      const response = await request.post(`${url}/__test/reset`);
      base.expect(response.ok(), `reset en ${url}`).toBeTruthy();
    }
    await use();
  }, { auto: true }],

  reserva360: async ({ page }, use) => {
    await use(new Reserva360Page(page));
  }
});

module.exports = { test, expect: base.expect };
