// Configuración común de la suite de rendimiento.
// Las URLs se pueden sobrescribir: k6 run -e BASE_URL=http://127.0.0.1:3100 ...

// Gateway (punto de entrada del navegador): flujo medido principal.
export const BASE_URL = __ENV.BASE_URL || "http://127.0.0.1:3000";
// Servicios directos: preparación de datos y medición por salto (R-09).
export const INVENTORY_URL = __ENV.INVENTORY_URL || "http://127.0.0.1:4001";
export const BOOKING_URL = __ENV.BOOKING_URL || "http://127.0.0.1:4002";

// Dataset fijo para todos los escenarios (comparabilidad): 1000 habitaciones
// PERF-* + las 3 iniciales. Cada reserva usa una habitación distinta.
export const SEED_ROOMS = Number(__ENV.SEED_ROOMS || 1000);

// Tiempos de espera del usuario virtual entre iteraciones (think time).
export const THINK_TIME_QUERY_S = 1;
export const THINK_TIME_BOOKING_S = 5;

// Thresholds = Quality Gate (objetivos de laboratorio del enunciado).
export const THRESHOLDS = {
  http_req_failed: ["rate<0.01"],
  checks: ["rate>0.99"],
  "http_req_duration{flow:query}": ["p(95)<800"],
  "http_req_duration{flow:booking}": ["p(95)<1500"],
  // Flujo de reserva completo (consulta de disponibilidad + creación).
  booking_flow_duration: ["p(95)<1500"]
};

// Submétricas informativas por salto (sin objetivo bloqueante): se declaran
// para que k6 las calcule y aparezcan en el resumen.
export const HOP_METRICS = {
  "http_req_duration{flow:hop_compare,hop:gateway}": ["max>=0"],
  "http_req_duration{flow:hop_compare,hop:direct}": ["max>=0"]
};

export const SUMMARY_TREND_STATS = ["avg", "min", "med", "max", "p(90)", "p(95)", "p(99)"];
