// PERF-04 · SPIKE · base de 5 VUs, pico a 40 VUs en 10 s, recuperación (~3,5 min).
// Propósito: observar la reacción ante un pico repentino (p. ej. el inicio
// de una promoción) y si el sistema se recupera al volver a la carga base.
import { THRESHOLDS, HOP_METRICS, SUMMARY_TREND_STATS } from "../lib/config.js";
import { prepareData, browseRooms, bookRoom, compareHops } from "../lib/flows.js";
import { makeHandleSummary } from "../lib/summary.js";

const spike = (base, peak) => [
  { duration: "30s", target: base },  // carga base
  { duration: "10s", target: peak },  // pico repentino
  { duration: "1m", target: peak },   // sostener el pico
  { duration: "10s", target: base },  // caída
  { duration: "1m30s", target: base },// recuperación
  { duration: "10s", target: 0 }
];

export const options = {
  scenarios: {
    consultas: { executor: "ramping-vus", startVUs: 0, stages: spike(4, 30), exec: "consultas" },
    reservas: { executor: "ramping-vus", startVUs: 0, stages: spike(1, 10), exec: "reservas" },
    salto: { executor: "constant-vus", vus: 1, duration: "3m30s", exec: "salto" }
  },
  thresholds: { ...THRESHOLDS, ...HOP_METRICS },
  summaryTrendStats: SUMMARY_TREND_STATS
};

export const setup = prepareData;
export const consultas = () => browseRooms();
export const reservas = (data) => bookRoom(data);
export const salto = () => compareHops();
export const handleSummary = makeHandleSummary("spike");
