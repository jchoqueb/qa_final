// PERF-03 · STRESS · escalones 10 → 20 → 40 → 60 VUs (9 min).
// Propósito: identificar el punto de degradación. Cada escalón sube y luego
// se mantiene 1 minuto para observar el comportamiento estabilizado.
// Los thresholds del laboratorio se evalúan igual (informativos: se espera
// que puedan incumplirse); un umbral de seguridad aborta si el sistema colapsa.
import { THRESHOLDS, HOP_METRICS, SUMMARY_TREND_STATS } from "../lib/config.js";
import { prepareData, browseRooms, bookRoom, compareHops } from "../lib/flows.js";
import { makeHandleSummary } from "../lib/summary.js";

// Escalones totales 10/20/40/60 repartidos 75 % consultas, 25 % reservas.
const steps = (s1, s2, s3, s4) => [
  { duration: "1m", target: s1 }, { duration: "1m", target: s1 },
  { duration: "1m", target: s2 }, { duration: "1m", target: s2 },
  { duration: "1m", target: s3 }, { duration: "1m", target: s3 },
  { duration: "1m", target: s4 }, { duration: "1m30s", target: s4 },
  { duration: "30s", target: 0 }
];

export const options = {
  scenarios: {
    consultas: { executor: "ramping-vus", startVUs: 0, stages: steps(8, 15, 30, 45), exec: "consultas" },
    reservas: { executor: "ramping-vus", startVUs: 0, stages: steps(2, 5, 10, 15), exec: "reservas" },
    salto: { executor: "constant-vus", vus: 1, duration: "9m", exec: "salto" }
  },
  thresholds: {
    ...THRESHOLDS,
    ...HOP_METRICS,
    // Umbral de seguridad: detener la prueba si más del 10 % de las
    // solicitudes falla (el sistema ya colapsó; seguir no aporta información).
    "http_req_failed{scenario:consultas}": [{ threshold: "rate<0.10", abortOnFail: true, delayAbortEval: "30s" }]
  },
  summaryTrendStats: SUMMARY_TREND_STATS
};

export const setup = prepareData;
export const consultas = () => browseRooms();
export const reservas = (data) => bookRoom(data);
export const salto = () => compareHops();
export const handleSummary = makeHandleSummary("stress");
