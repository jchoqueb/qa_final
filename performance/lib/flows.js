// Flujos de usuario reutilizados por todos los escenarios.
import http from "k6/http";
import { check, sleep } from "k6";
import exec from "k6/execution";
import { Counter, Trend } from "k6/metrics";
import {
  BASE_URL, INVENTORY_URL, BOOKING_URL, SEED_ROOMS,
  THINK_TIME_QUERY_S, THINK_TIME_BOOKING_S
} from "./config.js";

// Métricas personalizadas.
export const bookingFlowDuration = new Trend("booking_flow_duration", true);
export const bookingsConfirmed = new Counter("bookings_confirmed");
export const businessConflicts = new Counter("business_conflicts"); // 409: error funcional
export const serverErrors = new Counter("server_errors");           // 5xx: saturación o fallo
export const roomsExhausted = new Counter("rooms_exhausted");       // límite del dataset

const JSON_HEADERS = { headers: { "Content-Type": "application/json" } };

function classify(response) {
  if (response.status === 409) businessConflicts.add(1);
  if (response.status >= 500 || response.status === 0) serverErrors.add(1);
}

/**
 * setup(): restablece los datos y siembra el dataset de carga.
 * Requiere los servicios iniciados con TEST_MODE (npm run start:test).
 */
export function prepareData() {
  const resetInventory = http.post(`${INVENTORY_URL}/__test/reset`, null, { tags: { flow: "setup" } });
  const resetBooking = http.post(`${BOOKING_URL}/__test/reset`, null, { tags: { flow: "setup" } });
  if (resetInventory.status !== 200 || resetBooking.status !== 200) {
    exec.test.abort("No se pudo restablecer los datos. ¿Servicios iniciados con TEST_MODE (npm run start:test)?");
  }
  const seed = http.post(`${INVENTORY_URL}/__test/seed`, JSON.stringify({ count: SEED_ROOMS }), {
    ...JSON_HEADERS, tags: { flow: "setup" }
  });
  if (seed.status !== 201) exec.test.abort(`Seed falló: HTTP ${seed.status} ${seed.body}`);

  const list = http.get(`${BASE_URL}/api/inventory/rooms`, { tags: { flow: "setup" } });
  if (list.status !== 200) exec.test.abort(`El gateway no responde en ${BASE_URL}: HTTP ${list.status}`);
  return { seededRooms: SEED_ROOMS, listSizeBytes: list.body.length };
}

/**
 * Usuario que consulta: carga el listado (como la pantalla inicial) y revisa
 * el detalle y la disponibilidad de una habitación.
 * @param {boolean} withThinkTime false en modelos de tasa de llegada (breakpoint)
 */
export function browseRooms(withThinkTime = true) {
  const params = { tags: { flow: "query", hop: "gateway", endpoint: "list_rooms" } };
  const list = http.get(`${BASE_URL}/api/inventory/rooms`, params);
  check(list, {
    "listado: HTTP 200": (r) => r.status === 200,
    "listado: contiene habitaciones": (r) => r.status === 200 && r.json("data.#") > 0
  });
  classify(list);

  const roomId = exec.vu.idInTest % 2 === 0 ? "R101" : "R102";
  const availability = http.get(`${BASE_URL}/api/inventory/rooms/${roomId}/availability`, {
    tags: { flow: "query", hop: "gateway", endpoint: "availability" }
  });
  check(availability, {
    "disponibilidad: HTTP 200": (r) => r.status === 200,
    "disponibilidad: campo available booleano": (r) => r.status === 200 && typeof r.json("available") === "boolean"
  });
  classify(availability);

  if (withThinkTime) sleep(THINK_TIME_QUERY_S);
}

/**
 * Usuario que reserva: consulta la disponibilidad de una habitación libre y
 * crea la reserva a través del gateway. Cada iteración usa una habitación
 * distinta del dataset (PERF-00001, PERF-00002, ...).
 */
export function bookRoom(data) {
  const index = exec.scenario.iterationInTest;
  if (index >= data.seededRooms) {
    roomsExhausted.add(1);
    sleep(THINK_TIME_BOOKING_S);
    return;
  }
  const roomId = `PERF-${String(index + 1).padStart(5, "0")}`;
  const startedAt = Date.now();

  const availability = http.get(`${BASE_URL}/api/inventory/rooms/${roomId}/availability`, {
    tags: { flow: "query", hop: "gateway", endpoint: "availability" }
  });
  const isAvailable = check(availability, {
    "reserva: habitación de prueba disponible": (r) => r.status === 200 && r.json("available") === true
  });
  classify(availability);

  if (isAvailable) {
    const payload = JSON.stringify({ customerName: `k6 VU-${exec.vu.idInTest} IT-${index}`, roomId, nights: 2 });
    const booking = http.post(`${BASE_URL}/api/bookings/bookings`, payload, {
      ...JSON_HEADERS, tags: { flow: "booking", hop: "gateway", endpoint: "create_booking" }
    });
    const confirmed = check(booking, {
      "reserva: HTTP 201": (r) => r.status === 201,
      "reserva: estado CONFIRMED": (r) => r.status === 201 && r.json("data.status") === "CONFIRMED"
    });
    classify(booking);
    if (confirmed) bookingsConfirmed.add(1);
    bookingFlowDuration.add(Date.now() - startedAt);
  }

  sleep(THINK_TIME_BOOKING_S);
}

/**
 * Medición por salto (R-09): la misma consulta a través del gateway y
 * directamente contra Inventory. La diferencia estima el costo del gateway.
 */
export function compareHops() {
  const viaGateway = http.get(`${BASE_URL}/api/inventory/rooms/R101`, {
    tags: { flow: "hop_compare", hop: "gateway", endpoint: "room_detail" }
  });
  const direct = http.get(`${INVENTORY_URL}/rooms/R101`, {
    tags: { flow: "hop_compare", hop: "direct", endpoint: "room_detail" }
  });
  check(viaGateway, { "salto gateway: HTTP 200": (r) => r.status === 200 });
  check(direct, { "salto directo: HTTP 200": (r) => r.status === 200 });
  sleep(1);
}
