// Integración del Gateway con Inventory API y Booking API reales:
// verifica que las rutas que usa el navegador lleguen al servicio correcto
// y que el gateway responda de forma controlada si un servicio no está.
const { startService, resetState, getFreePort } = require("../support/services");
const { get, post } = require("../support/http");

let inventory;
let booking;
let gateway;

beforeAll(async () => {
  inventory = await startService("inventory");
  booking = await startService("booking", { env: { INVENTORY_URL: inventory.url } });
  gateway = await startService("gateway", {
    env: { INVENTORY_URL: inventory.url, BOOKING_URL: booking.url }
  });
});

afterAll(async () => {
  await gateway?.stop();
  await booking?.stop();
  await inventory?.stop();
});

beforeEach(async () => {
  await resetState(inventory, booking);
});

describe("IT-09 Enrutamiento del gateway", () => {
  test("GET /api/health responde el estado del gateway", async () => {
    const response = await get(`${gateway.url}/api/health`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ service: "reserva360-gateway", status: "UP" });
  });

  test("GET /api/inventory/rooms devuelve las habitaciones de Inventory", async () => {
    const response = await get(`${gateway.url}/api/inventory/rooms`);

    expect(response.status).toBe(200);
    expect(response.body.data.map(r => r.id)).toEqual(["R101", "R102", "R103"]);
  });

  test("GET /api/inventory/rooms/:id/availability conserva el 404 y el error de Inventory", async () => {
    const response = await get(`${gateway.url}/api/inventory/rooms/R999/availability`);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("ROOM_NOT_FOUND");
  });

  test("POST /api/bookings/bookings crea la reserva extremo a extremo y se refleja en ambos servicios", async () => {
    const created = await post(`${gateway.url}/api/bookings/bookings`, {
      customerName: "Ana Pérez", roomId: "R101", nights: 2
    });

    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe("CONFIRMED");

    const bookings = await get(`${gateway.url}/api/bookings/bookings`);
    expect(bookings.body.data).toEqual([created.body.data]);

    const room = await get(`${gateway.url}/api/inventory/rooms/R101`);
    expect(room.body.data.available).toBe(false);
  });

  test("POST /api/bookings/bookings conserva el 400 de validación de Booking", async () => {
    const response = await post(`${gateway.url}/api/bookings/bookings`, { customerName: "", roomId: "R101", nights: 2 });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  test.failing("[DEF-01] GET /api/inventory (ruta raíz) devuelve el listado de habitaciones", async () => {
    // El gateway pretende mapear "/" a "/rooms" reasignando req.path,
    // propiedad de solo lectura en Express: la asignación se ignora.
    const response = await get(`${gateway.url}/api/inventory`);

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(3);
  });
});

describe("IT-09 Gateway con un servicio no disponible", () => {
  let gatewaySinBooking;

  beforeAll(async () => {
    const closedPort = await getFreePort();
    gatewaySinBooking = await startService("gateway", {
      env: { INVENTORY_URL: inventory.url, BOOKING_URL: `http://127.0.0.1:${closedPort}` }
    });
  });

  afterAll(async () => {
    await gatewaySinBooking?.stop();
  });

  test("responde 503 UPSTREAM_UNAVAILABLE si Booking no responde", async () => {
    const response = await get(`${gatewaySinBooking.url}/api/bookings/bookings`);

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      error: { code: "UPSTREAM_UNAVAILABLE", message: expect.any(String) }
    });
  });

  test("las rutas de Inventory siguen funcionando aunque Booking esté caído", async () => {
    const response = await get(`${gatewaySinBooking.url}/api/inventory/rooms`);

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(3);
  });
});
