// PERF-02 · LOAD · rampa hasta 20 VUs, meseta de 4 min, descenso (6 min).
// Propósito: evaluar la carga esperada y la estabilidad. Mezcla de usuarios:
// 75 % consulta habitaciones y 25 % crea reservas (proporción habitual entre
// navegación y conversión), más 1 VU de medición por salto.
import { THRESHOLDS, HOP_METRICS, SUMMARY_TREND_STATS } from "../lib/config.js";
import { prepareData, browseRooms, bookRoom, compareHops } from "../lib/flows.js";
import { makeHandleSummary } from "../lib/summary.js";

const profile = (peak) => [
  { duration: "1m", target: peak }, // ramp-up
  { duration: "4m", target: peak }, // meseta
  { duration: "1m", target: 0 }     // ramp-down
];

export const options = {
  scenarios: {
    consultas: { executor: "ramping-vus", startVUs: 0, stages: profile(15), exec: "consultas" },
    reservas: { executor: "ramping-vus", startVUs: 0, stages: profile(5), exec: "reservas" },
    salto: { executor: "constant-vus", vus: 1, duration: "6m", exec: "salto" }
  },
  thresholds: { ...THRESHOLDS, ...HOP_METRICS },
  summaryTrendStats: SUMMARY_TREND_STATS
};

export const setup = prepareData;
export const consultas = () => browseRooms();
export const reservas = (data) => bookRoom(data);
export const salto = () => compareHops();
export const handleSummary = makeHandleSummary("load");
