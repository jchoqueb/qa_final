// PERF-01 · SMOKE · 1 VU durante 1 minuto.
// Propósito: comprobar que el script y los endpoints funcionan antes de
// cualquier carga. Es el Quality Gate de rendimiento en cada pull request.
import { THRESHOLDS, HOP_METRICS, SUMMARY_TREND_STATS } from "../lib/config.js";
import { prepareData, browseRooms, bookRoom, compareHops } from "../lib/flows.js";
import { makeHandleSummary } from "../lib/summary.js";

export const options = {
  scenarios: {
    smoke: { executor: "constant-vus", vus: 1, duration: "1m", exec: "smokeFlow" }
  },
  thresholds: { ...THRESHOLDS, ...HOP_METRICS },
  summaryTrendStats: SUMMARY_TREND_STATS
};

export const setup = prepareData;

// Un único usuario recorre todos los flujos: consulta, reserva y medición por salto.
export function smokeFlow(data) {
  browseRooms();
  bookRoom(data);
  compareHops();
}

export const handleSummary = makeHandleSummary("smoke");
