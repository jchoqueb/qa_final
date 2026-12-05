// PERF-05 · BREAKPOINT (exploratorio, complementa a PERF-03 Stress).
//
// El stress por VUs (modelo cerrado con think time) llegó a 60 VUs ≈ 50 req/s
// sin degradación. Para encontrar el límite real se usa un modelo ABIERTO:
// la tasa de llegada (iteraciones/s) aumenta por escalones, sin think time,
// independientemente de cuánto tarde el sistema en responder. La prueba se
// detiene automáticamente al incumplir los objetivos: ese instante indica el
// punto de degradación del flujo de consulta.
import { SUMMARY_TREND_STATS } from "../lib/config.js";
import { prepareData, browseRooms } from "../lib/flows.js";
import { makeHandleSummary } from "../lib/summary.js";

export const options = {
  scenarios: {
    breakpoint: {
      executor: "ramping-arrival-rate",
      startRate: 10,
      timeUnit: "1s",
      preAllocatedVUs: 50,
      maxVUs: 300,
      // Cada iteración = 2 solicitudes (listado + disponibilidad).
      stages: [
        { duration: "1m", target: 25 },
        { duration: "1m", target: 50 },
        { duration: "1m", target: 100 },
        { duration: "1m", target: 150 },
        { duration: "1m", target: 200 },
        { duration: "1m", target: 300 }
      ],
      exec: "consultas"
    }
  },
  thresholds: {
    // Mismo objetivo que el escenario de carga, ahora como condición de corte.
    "http_req_duration{flow:query}": [{ threshold: "p(95)<800", abortOnFail: true, delayAbortEval: "15s" }],
    http_req_failed: [{ threshold: "rate<0.01", abortOnFail: true, delayAbortEval: "15s" }],
    checks: ["rate>0.99"]
  },
  summaryTrendStats: SUMMARY_TREND_STATS
};

export const setup = prepareData;
export const consultas = () => browseRooms(false);
export const handleSummary = makeHandleSummary("breakpoint");
