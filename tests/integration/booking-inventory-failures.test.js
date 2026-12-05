// Integración de Booking API con un stub de Inventory controlado por la prueba.
// Se usa para verificar qué llamadas realiza Booking hacia Inventory y para
// simular condiciones que el Inventory real no produce: caída, latencia,
// respuestas no procesables y conflictos tardíos.
//
// Las pruebas marcadas con test.failing describen el comportamiento CORRECTO
// y documentan un defecto conocido (ver docs/defectos.md): Jest las reporta
// como aprobadas mientras el defecto exista y fallarán cuando se corrija,
// indicando que deben convertirse en pruebas normales.
const { startService, getFreePort } = require("../support/services");
const { startInventoryStub } = require("../support/inventory-stub");
const { get, post } = require("../support/http");

let stub;
let booking;

const createBooking = (body, opts) => post(`${booking.url}/bookings`, body, opts);
const listBookings = async () => (await get(`${booking.url}/bookings`)).body.data;
const stubCallsTo = (suffix) => stub.calls.filter(c => c.path.endsWith(suffix));

beforeAll(async () => {
  stub = await startInventoryStub();
  booking = await startService("booking", { env: { INVENTORY_URL: stub.url } });
});

afterAll(async () => {
  await booking?.stop();
  await stub?.stop();
});

beforeEach(async () => {
  stub.reset();
  await post(`${booking.url}/__test/reset`);
});

describe("IT-04 Datos inválidos", () => {
  const valid = { customerName: "Ana Pérez", roomId: "R101", nights: 2 };

  test.each([
    ["cuerpo vacío", {}],
    ["sin customerName", { roomId: "R101", nights: 2 }],
    ["customerName vacío", { ...valid, customerName: "" }],
    ["customerName solo espacios", { ...valid, customerName: "   " }],
    ["customerName numérico", { ...valid, customerName: 123 }],
    ["sin roomId", { customerName: "Ana", nights: 2 }],
    ["roomId numérico", { ...valid, roomId: 101 }],
    ["sin nights", { customerName: "Ana", roomId: "R101" }],
    ["nights = 0 (límite inferior - 1)", { ...valid, nights: 0 }],
    ["nights = 31 (límite superior + 1)", { ...valid, nights: 31 }],
    ["nights negativo", { ...valid, nights: -1 }],
    ["nights decimal", { ...valid, nights: 2.5 }],
    ["nights como texto", { ...valid, nights: "2" }],
    ["nights nulo", { ...valid, nights: null }]
  ])("rechaza %s con 400 VALIDATION_ERROR sin invocar Inventory", async (_caso, body) => {
    const response = await createBooking(body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: "VALIDATION_ERROR", message: expect.any(String) }
    });
    expect(stub.calls).toHaveLength(0);
    expect(await listBookings()).toEqual([]);
  });

  test("rechaza un cuerpo que no es JSON válido sin invocar Inventory", async () => {
    const response = await createBooking("{ esto no es json");

    expect(response.status).toBe(400);
    expect(stub.calls).toHaveLength(0);
  });

  test.each([1, 30])("acepta el valor límite nights = %i e invoca Inventory", async (nights) => {
    const response = await createBooking({ ...valid, nights });

    expect(response.status).toBe(201);
    expect(response.body.data.nights).toBe(nights);
    expect(stubCallsTo("/availability")).toHaveLength(1);
    expect(stubCallsTo("/reserve")).toHaveLength(1);
  });

  test.failing("[DEF-04] rechaza un customerName de 1 carácter, igual que la UI (minlength=2)", async () => {
    const response = await createBooking({ ...valid, customerName: "A" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("IT-05 Inventory no disponible", () => {
  let bookingSinInventory;

  beforeAll(async () => {
    // Puerto libre en el que no escucha ningún proceso: conexión rechazada.
    const closedPort = await getFreePort();
    bookingSinInventory = await startService("booking", {
      env: { INVENTORY_URL: `http://127.0.0.1:${closedPort}` }
    });
  });

  afterAll(async () => {
    await bookingSinInventory?.stop();
  });

  test("responde 503 INVENTORY_SERVICE_UNAVAILABLE y no crea la reserva", async () => {
    const response = await post(`${bookingSinInventory.url}/bookings`, {
      customerName: "Ana Pérez", roomId: "R101", nights: 2
    });

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      error: { code: "INVENTORY_SERVICE_UNAVAILABLE", message: expect.any(String) }
    });
    const list = await get(`${bookingSinInventory.url}/bookings`);
    expect(list.body.data).toEqual([]);
  });

  test("Booking sigue operativo después del fallo (health y listado responden)", async () => {
    await post(`${bookingSinInventory.url}/bookings`, { customerName: "Ana", roomId: "R101", nights: 2 });

    const health = await get(`${bookingSinInventory.url}/health`);
    expect(health.status).toBe(200);
    expect(health.body.status).toBe("UP");
  });
});

describe("IT-06 Respuesta no procesable del proveedor", () => {
  test("si /reserve devuelve un cuerpo no JSON, responde 503 de forma controlada y no registra la reserva", async () => {
    stub.on({ reserve: (_req, res) => res.status(200).type("text/plain").send("OK") });

    const response = await createBooking({ customerName: "Ana Pérez", roomId: "R101", nights: 2 });

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe("INVENTORY_SERVICE_UNAVAILABLE");
    expect(await listBookings()).toEqual([]);
  });

  test.failing("[DEF-03] no deja la habitación bloqueada en Inventory si la reserva no se registra", async () => {
    // Stub con estado: /reserve bloquea la habitación y luego responde un
    // cuerpo corrupto, simulando un fallo de comunicación posterior al bloqueo.
    const roomState = { R101: { available: true } };
    stub.on({
      availability: (req, res) => res.json({ roomId: req.params.id, available: roomState[req.params.id].available, checkedAt: new Date().toISOString() }),
      reserve: (req, res) => {
        roomState[req.params.id].available = false;
        res.status(200).type("text/plain").send("respuesta truncada");
      }
    });

    const response = await createBooking({ customerName: "Ana Pérez", roomId: "R101", nights: 2 });
    const bookings = await listBookings();

    expect(response.status).not.toBe(201);
    expect(bookings).toEqual([]);
    // Estado consistente esperado: sin reserva registrada, la habitación debe
    // quedar disponible (Booking debería compensar liberando el bloqueo).
    expect(roomState.R101.available).toBe(true);
  });
});

describe("IT-08 Latencia del proveedor", () => {
  const INVENTORY_DELAY_MS = 6000;
  const MAX_ACCEPTABLE_MS = 3000;

  test.failing(`[DEF-02] responde de forma controlada en menos de ${MAX_ACCEPTABLE_MS} ms aunque Inventory tarde ${INVENTORY_DELAY_MS} ms`, async () => {
    stub.on({
      availability: (req, res) => {
        setTimeout(() => res.json({ roomId: req.params.id, available: true, checkedAt: new Date().toISOString() }), INVENTORY_DELAY_MS);
      }
    });

    // Si Booking no aplica timeout, el cliente aborta a los MAX_ACCEPTABLE_MS.
    const response = await createBooking(
      { customerName: "Ana Pérez", roomId: "R101", nights: 2 },
      { timeoutMs: MAX_ACCEPTABLE_MS }
    );

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe("INVENTORY_SERVICE_UNAVAILABLE");
  }, 15000);
});

describe("IT-10 Conflicto tardío al reservar", () => {
  test("si Inventory informa disponible pero /reserve responde 409, se propaga el conflicto sin crear reserva", async () => {
    // Simula que otro cliente bloqueó la habitación entre ambas llamadas.
    stub.on({
      reserve: (_req, res) => res.status(409).json({ error: { code: "ROOM_UNAVAILABLE", message: "La habitación no está disponible" } })
    });

    const response = await createBooking({ customerName: "Ana Pérez", roomId: "R101", nights: 2 });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("ROOM_UNAVAILABLE");
    expect(await listBookings()).toEqual([]);
    // Booking siguió el orden esperado: primero consulta, luego reserva.
    expect(stub.calls.map(c => `${c.method} ${c.path}`)).toEqual([
      "GET /rooms/R101/availability",
      "POST /rooms/R101/reserve"
    ]);
  });

  test("si Inventory responde no disponible, Booking no intenta reservar", async () => {
    stub.on({
      availability: (req, res) => res.json({ roomId: req.params.id, available: false, checkedAt: new Date().toISOString() })
    });

    const response = await createBooking({ customerName: "Ana Pérez", roomId: "R101", nights: 2 });

    expect(response.status).toBe(409);
    expect(stubCallsTo("/reserve")).toHaveLength(0);
  });
});
