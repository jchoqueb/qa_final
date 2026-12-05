// Integración Booking API <-> Inventory API con ambos servicios reales.
// Cada prueba parte de los datos iniciales (reset) y verifica, además del
// código HTTP, los efectos sobre el estado de ambos servicios.
const { startService, resetState } = require("../support/services");
const { get, post } = require("../support/http");

let inventory;
let booking;

const ISO_8601 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

const createBooking = (body) => post(`${booking.url}/bookings`, body);
const listBookings = async () => (await get(`${booking.url}/bookings`)).body.data;
const availabilityOf = async (roomId) => (await get(`${inventory.url}/rooms/${roomId}/availability`)).body.available;

beforeAll(async () => {
  inventory = await startService("inventory");
  booking = await startService("booking", { env: { INVENTORY_URL: inventory.url } });
});

afterAll(async () => {
  await booking?.stop();
  await inventory?.stop();
});

beforeEach(async () => {
  await resetState(inventory, booking);
});

describe("IT-01 Reserva exitosa", () => {
  test("confirma la reserva, bloquea la habitación en Inventory y la registra en Booking", async () => {
    expect(await availabilityOf("R101")).toBe(true);

    const response = await createBooking({ customerName: "  Ana Pérez  ", roomId: "R101", nights: 2 });

    expect(response.status).toBe(201);
    expect(response.body.data).toEqual({
      id: "B0001",
      customerName: "Ana Pérez", // se recortan los espacios
      roomId: "R101",
      nights: 2,
      status: "CONFIRMED",
      createdAt: expect.stringMatching(ISO_8601)
    });

    // Efecto en Inventory: la habitación deja de estar disponible.
    expect(await availabilityOf("R101")).toBe(false);
    // Efecto en Booking: la reserva queda registrada tal como se devolvió.
    expect(await listBookings()).toEqual([response.body.data]);
  });

  test("una segunda reserva de la misma habitación se rechaza con 409", async () => {
    expect((await createBooking({ customerName: "Ana", roomId: "R101", nights: 2 })).status).toBe(201);

    const second = await createBooking({ customerName: "Luis", roomId: "R101", nights: 1 });

    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe("ROOM_UNAVAILABLE");
    expect(await listBookings()).toHaveLength(1);
  });
});

describe("IT-02 Habitación no disponible", () => {
  test("rechaza R103 con 409 ROOM_UNAVAILABLE sin crear reserva ni alterar el inventario", async () => {
    const response = await createBooking({ customerName: "Ana Pérez", roomId: "R103", nights: 2 });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: "ROOM_UNAVAILABLE", message: expect.any(String) }
    });
    expect(await listBookings()).toEqual([]);
    // El resto del inventario no se ve afectado.
    expect(await availabilityOf("R101")).toBe(true);
    expect(await availabilityOf("R102")).toBe(true);
    expect(await availabilityOf("R103")).toBe(false);
  });
});

describe("IT-03 Habitación inexistente", () => {
  test("propaga 404 ROOM_NOT_FOUND de Inventory de forma controlada y no crea reserva", async () => {
    const response = await createBooking({ customerName: "Ana Pérez", roomId: "R999", nights: 2 });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "ROOM_NOT_FOUND", message: expect.any(String) }
    });
    expect(await listBookings()).toEqual([]);
  });

  test("codifica el roomId en la URL hacia Inventory (no permite recorrer rutas)", async () => {
    const response = await createBooking({ customerName: "Ana Pérez", roomId: "../rooms", nights: 2 });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("ROOM_NOT_FOUND");
    expect(await listBookings()).toEqual([]);
  });
});

describe("IT-07 Concurrencia sobre la misma habitación", () => {
  test("de 5 solicitudes simultáneas por R102 solo una se confirma y el resto recibe 409", async () => {
    const attempts = Array.from({ length: 5 }, (_, i) =>
      createBooking({ customerName: `Cliente ${i + 1}`, roomId: "R102", nights: 1 })
    );

    const responses = await Promise.all(attempts);
    const statuses = responses.map(r => r.status).sort();

    expect(statuses).toEqual([201, 409, 409, 409, 409]);
    responses
      .filter(r => r.status === 409)
      .forEach(r => expect(r.body.error.code).toBe("ROOM_UNAVAILABLE"));

    // Consistencia: exactamente una reserva y la habitación bloqueada.
    const bookings = await listBookings();
    expect(bookings).toHaveLength(1);
    expect(bookings[0].roomId).toBe("R102");
    expect(await availabilityOf("R102")).toBe(false);
  });

  test("reservas simultáneas de habitaciones distintas se confirman todas con IDs únicos", async () => {
    const responses = await Promise.all([
      createBooking({ customerName: "Ana", roomId: "R101", nights: 1 }),
      createBooking({ customerName: "Luis", roomId: "R102", nights: 1 })
    ]);

    expect(responses.map(r => r.status)).toEqual([201, 201]);
    const ids = responses.map(r => r.body.data.id);
    expect(new Set(ids).size).toBe(2);
    expect(await listBookings()).toHaveLength(2);
  });
});
