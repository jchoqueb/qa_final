// Pruebas de contrato – lado CONSUMIDOR (Booking API).
//
// Cada prueba declara una interacción que Booking espera de Inventory API
// (método, ruta, código HTTP, cabeceras y estructura/tipos del cuerpo) y
// ejecuta el cliente real de Booking (src/inventory-client.js) contra el
// mock server de Pact. Si el cliente no realiza exactamente la solicitud
// declarada, la prueba falla. Al terminar se genera el contrato en
// pacts/BookingAPI-InventoryAPI.json, que luego verifica el proveedor.
const fs = require("fs");
const path = require("path");
const { PactV3, MatchersV3 } = require("@pact-foundation/pact");
const { createInventoryClient } = require("../../../src/inventory-client");

const { string, regex } = MatchersV3;
const PACT_DIR = path.resolve(__dirname, "..", "..", "..", "pacts");

// Formatos acordados en el contrato.
const ISO_8601 = "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d+)?Z$";
const JSON_HEADERS = { "Content-Type": regex("application\\/json.*", "application/json; charset=utf-8") };

// Estructura estable de error del proveedor: { error: { code, message } }.
const errorBody = (code, message) => ({ error: { code, message: string(message) } });

// Estados del proveedor (se preparan en la verificación con /__test/reset).
const STATE_R101_AVAILABLE = "la habitación R101 existe y está disponible";
const STATE_R103_UNAVAILABLE = "la habitación R103 existe y no está disponible";
const STATE_R999_MISSING = "la habitación R999 no existe";

// Contrato limpio en cada ejecución (evita interacciones obsoletas).
fs.rmSync(path.join(PACT_DIR, "BookingAPI-InventoryAPI.json"), { force: true });

const provider = new PactV3({
  consumer: "BookingAPI",
  provider: "InventoryAPI",
  dir: PACT_DIR,
  logLevel: "warn"
});

describe("Contrato Booking API → Inventory API", () => {
  test("CT-01 consulta de disponibilidad exitosa: 200 con available=true", async () => {
    provider
      .given(STATE_R101_AVAILABLE)
      .uponReceiving("una consulta de disponibilidad de una habitación disponible")
      .withRequest({ method: "GET", path: "/rooms/R101/availability" })
      .willRespondWith({
        status: 200,
        headers: JSON_HEADERS,
        body: {
          roomId: string("R101"),
          available: true,
          checkedAt: regex(ISO_8601, "2026-12-05T10:00:00.000Z")
        }
      });

    await provider.executeTest(async (mockServer) => {
      const result = await createInventoryClient(mockServer.url).getAvailability("R101");

      expect(result.ok).toBe(true);
      expect(result.status).toBe(200);
      expect(result.body.roomId).toBe("R101");
      expect(result.body.available).toBe(true);
    });
  });

  test("CT-02 consulta de disponibilidad de habitación ocupada: 200 con available=false", async () => {
    provider
      .given(STATE_R103_UNAVAILABLE)
      .uponReceiving("una consulta de disponibilidad de una habitación no disponible")
      .withRequest({ method: "GET", path: "/rooms/R103/availability" })
      .willRespondWith({
        status: 200,
        headers: JSON_HEADERS,
        body: {
          roomId: string("R103"),
          available: false,
          checkedAt: regex(ISO_8601, "2026-12-05T10:00:00.000Z")
        }
      });

    await provider.executeTest(async (mockServer) => {
      const result = await createInventoryClient(mockServer.url).getAvailability("R103");

      expect(result.ok).toBe(true);
      expect(result.body.available).toBe(false);
    });
  });

  test("CT-03 consulta de habitación inexistente: 404 ROOM_NOT_FOUND", async () => {
    provider
      .given(STATE_R999_MISSING)
      .uponReceiving("una consulta de disponibilidad de una habitación inexistente")
      .withRequest({ method: "GET", path: "/rooms/R999/availability" })
      .willRespondWith({
        status: 404,
        headers: JSON_HEADERS,
        body: errorBody("ROOM_NOT_FOUND", "Habitación no encontrada")
      });

    await provider.executeTest(async (mockServer) => {
      const result = await createInventoryClient(mockServer.url).getAvailability("R999");

      expect(result.ok).toBe(false);
      expect(result.status).toBe(404);
      expect(result.body.error.code).toBe("ROOM_NOT_FOUND");
    });
  });

  test("CT-04 solicitud de reserva de inventario exitosa: 200 con reserved=true y status HELD", async () => {
    provider
      .given(STATE_R101_AVAILABLE)
      .uponReceiving("una solicitud de reserva de una habitación disponible")
      .withRequest({ method: "POST", path: "/rooms/R101/reserve" })
      .willRespondWith({
        status: 200,
        headers: JSON_HEADERS,
        body: { roomId: string("R101"), reserved: true, status: "HELD" }
      });

    await provider.executeTest(async (mockServer) => {
      const result = await createInventoryClient(mockServer.url).reserveRoom("R101");

      expect(result.ok).toBe(true);
      expect(result.body).toEqual({ roomId: "R101", reserved: true, status: "HELD" });
    });
  });

  test("CT-05 conflicto al reservar una habitación no disponible: 409 ROOM_UNAVAILABLE", async () => {
    provider
      .given(STATE_R103_UNAVAILABLE)
      .uponReceiving("una solicitud de reserva de una habitación no disponible")
      .withRequest({ method: "POST", path: "/rooms/R103/reserve" })
      .willRespondWith({
        status: 409,
        headers: JSON_HEADERS,
        body: errorBody("ROOM_UNAVAILABLE", "La habitación no está disponible")
      });

    await provider.executeTest(async (mockServer) => {
      const result = await createInventoryClient(mockServer.url).reserveRoom("R103");

      expect(result.ok).toBe(false);
      expect(result.status).toBe(409);
      expect(result.body.error.code).toBe("ROOM_UNAVAILABLE");
    });
  });

  test("CT-06 error del proveedor al reservar una habitación inexistente: 404 con estructura de error estable", async () => {
    provider
      .given(STATE_R999_MISSING)
      .uponReceiving("una solicitud de reserva de una habitación inexistente")
      .withRequest({ method: "POST", path: "/rooms/R999/reserve" })
      .willRespondWith({
        status: 404,
        headers: JSON_HEADERS,
        body: errorBody("ROOM_NOT_FOUND", "Habitación no encontrada")
      });

    await provider.executeTest(async (mockServer) => {
      const result = await createInventoryClient(mockServer.url).reserveRoom("R999");

      expect(result.status).toBe(404);
      // Booking reenvía este cuerpo tal cual al cliente: su forma es contrato.
      expect(Object.keys(result.body)).toEqual(["error"]);
      expect(Object.keys(result.body.error).sort()).toEqual(["code", "message"]);
      expect(result.body.error.code).toBe("ROOM_NOT_FOUND");
    });
  });
});
