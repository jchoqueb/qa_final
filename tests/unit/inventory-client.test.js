// Pruebas unitarias del cliente HTTP de Booking hacia Inventory.
// Solo cubren riesgos de prioridad Crítica y Alta con lógica aislable:
//   R-01 (Crítica) Inventory lento o caído      → UT-05, UT-06 (DEF-02)
//   R-02 (Crítica) Ruptura de contrato           → UT-01 a UT-04
//   R-04 (Alta)    Estado inconsistente          → UT-07 (causa de DEF-03)
// fetch se reemplaza por un doble de prueba: no se abre ningún puerto.
const { createInventoryClient } = require("../../src/inventory-client");

const BASE_URL = "http://inventory.test";

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

let fetchMock;
let client;

beforeEach(() => {
  fetchMock = jest.spyOn(global, "fetch");
  client = createInventoryClient(BASE_URL);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("R-02 · Contrato del consumidor (petición y respuesta)", () => {
  test("UT-01 getAvailability usa GET /rooms/:id/availability y entrega estado y cuerpo", async () => {
    const body = { roomId: "R101", available: true, checkedAt: "2026-12-06T10:00:00.000Z" };
    fetchMock.mockResolvedValue(jsonResponse(200, body));

    const result = await client.getAvailability("R101");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/rooms/R101/availability`);
    expect(options.method).toBe("GET");
    expect(result).toEqual({ ok: true, status: 200, body });
  });

  test("UT-02 reserveRoom usa POST /rooms/:id/reserve", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { data: { id: "R101", available: false } }));

    const result = await client.reserveRoom("R101");

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/rooms/R101/reserve`);
    expect(options.method).toBe("POST");
    expect(result.ok).toBe(true);
  });

  test.each([
    ["../rooms", "..%2Frooms"],
    ["R101?x=1", "R101%3Fx%3D1"],
    ["R 101", "R%20101"]
  ])("UT-03 codifica el identificador %p para no alterar la ruta del proveedor", async (roomId, encoded) => {
    fetchMock.mockResolvedValue(jsonResponse(404, { error: { code: "ROOM_NOT_FOUND" } }));

    await client.getAvailability(roomId);

    expect(fetchMock.mock.calls[0][0]).toBe(`${BASE_URL}/rooms/${encoded}/availability`);
  });

  test.each([
    [404, { error: { code: "ROOM_NOT_FOUND", message: "Habitación no encontrada" } }],
    [409, { error: { code: "ROOM_UNAVAILABLE", message: "La habitación no está disponible" } }]
  ])("UT-04 una respuesta %i no lanza error y conserva el cuerpo de error del proveedor", async (status, body) => {
    fetchMock.mockResolvedValue(jsonResponse(status, body));

    const result = await client.reserveRoom("R101");

    expect(result).toEqual({ ok: false, status, body });
  });
});

describe("R-01 · Inventory lento o caído", () => {
  test("UT-05 un fallo de red rechaza la promesa (Booking lo traduce a 503)", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));

    await expect(client.getAvailability("R101")).rejects.toThrow("fetch failed");
  });

  // DEF-02: el cliente no limita el tiempo de espera. Esta prueba fallará (y Jest
  // avisará) cuando se agregue un timeout, p. ej. signal: AbortSignal.timeout(3000).
  test.failing("UT-06 [DEF-02] cada llamada a Inventory define un límite de tiempo (AbortSignal)", async () => {
    // Una respuesta nueva por llamada: el cuerpo de un Response solo puede leerse una vez.
    fetchMock.mockImplementation(async () => jsonResponse(200, { roomId: "R101", available: true }));

    await client.getAvailability("R101");
    await client.reserveRoom("R101");

    // Se valida la forma de la señal y no su clase (AbortSignal nativo vs. el de Jest).
    for (const [, options] of fetchMock.mock.calls) {
      expect(typeof options.signal?.aborted).toBe("boolean");
    }
  });
});

describe("R-04 · Estado inconsistente entre servicios", () => {
  // Causa de DEF-03: si /reserve ya bloqueó la habitación pero el cuerpo no es JSON,
  // el cliente rechaza la promesa y Booking responde 503 sin revertir el bloqueo.
  test("UT-07 un cuerpo que no es JSON rechaza la promesa aunque el estado sea 200", async () => {
    fetchMock.mockResolvedValue(new Response("<html>OK</html>", { status: 200, headers: { "content-type": "text/html" } }));

    // Se compara por nombre: el SyntaxError proviene del contexto nativo de Node, no del de Jest.
    await expect(client.reserveRoom("R101")).rejects.toMatchObject({ name: "SyntaxError" });
  });
});
