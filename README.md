# Reserva360 – Estrategia integral de aseguramiento de calidad

[![Reserva360 CI](https://github.com/jchoqueb/qa_final/actions/workflows/ci.yml/badge.svg)](https://github.com/jchoqueb/qa_final/actions/workflows/ci.yml)
[![Reserva360 Performance](https://github.com/jchoqueb/qa_final/actions/workflows/performance.yml/badge.svg)](https://github.com/jchoqueb/qa_final/actions/workflows/performance.yml)

Proyecto final del módulo **QA Automation y Estrategias de Testing Modernas**. Sobre la aplicación Reserva360 (tres servicios Node.js) se diseñó y automatizó una estrategia de calidad guiada por riesgos, con pruebas **unitarias (selectivas), de integración, contrato, UI y rendimiento**, integradas en un pipeline CI/CD con **Quality Gates** que bloquean la entrega y un **despliegue continuo** que se verifica automáticamente.

**Autor:** Juan Choque Baldiviezo

**Demo en línea:** [qa-final.onrender.com](https://qa-final.onrender.com/). Se despliega automáticamente desde `main` solo cuando el Quality Gate aprueba (plan gratuito: la primera carga puede tardar ≈ 1 min en despertar).

---

## Guía para el revisor

Cada entregable exigido en el enunciado (§6 *Entregables finales*), dónde encontrarlo y qué criterio de la rúbrica evidencia.

### Entregables finales → dónde están

| # | Entregable | Dónde está | Rúbrica |
|---|---|---|---|
| 1 | **Repositorio Git con la aplicación base y todo el código de pruebas** | Repositorio: [github.com/jchoqueb/qa_final](https://github.com/jchoqueb/qa_final)<br>Aplicación: [src/](src/) · [public/](public/)<br>Pruebas: [tests/](tests/) (integración, contrato, UI y, como adicional, unitarias) · [performance/](performance/) (k6)<br>Mapa completo: [Estructura del repositorio](#estructura-del-repositorio) | Base de todos los criterios |
| 2 | **Documento Test Strategy** | [docs/test-strategy.md](docs/test-strategy.md): [§4 riesgos priorizados (9, RPN)](docs/test-strategy.md#4-análisis-de-riesgos) · [§5 enfoque por nivel](docs/test-strategy.md#5-enfoque-por-nivel-de-prueba) · [§9 criterios de entrada/salida/suspensión](docs/test-strategy.md#9-criterios-de-entrada-salida-suspensión-y-reanudación) · [§10 Quality Gates y métricas](docs/test-strategy.md#10-quality-gates-y-métricas) · [§11 trazabilidad](docs/test-strategy.md#11-matriz-de-trazabilidad) · [§12 resultados y defectos](docs/test-strategy.md#12-resultados-y-defectos) | Test Strategy (15 %) |
| 3 | **Suites automatizadas de integración, contrato y UI** | Integración: [tests/integration/](tests/integration/), 10 pruebas, 40 casos ([§5.1](docs/test-strategy.md#51-integración))<br>Contrato: [tests/contract/](tests/contract/) y [pacts/](pacts/), 6 contratos Pact ([§5.2](docs/test-strategy.md#52-contrato))<br>UI: [tests/ui/](tests/ui/), 7 pruebas Playwright, 12 casos ([§5.3](docs/test-strategy.md#53-interfaz-de-usuario))<br>Adicional: [tests/unit/](tests/unit/), 7 pruebas unitarias del cliente HTTP para los riesgos Críticos y Altos, 10 casos ([§5.0](docs/test-strategy.md#50-unitario-selectivo-solo-riesgos-críticos-y-altos))<br>Detalle caso por caso: [tabla siguiente](#casos-exigidos-por-el-enunciado--prueba) | Integración, Contrato y UI (15 % c/u) |
| 4 | **Scripts k6 y reporte de resultados con análisis** | Scripts: [performance/scenarios/](performance/scenarios/) (smoke, load, stress, spike y breakpoint)<br>Reporte: [docs/informe-k6.md](docs/informe-k6.md): [thresholds](docs/informe-k6.md#33-métricas-y-thresholds) · [resultados](docs/informe-k6.md#4-resultados) · [análisis](docs/informe-k6.md#5-análisis) · [recomendaciones](docs/informe-k6.md#6-recomendaciones)<br>Dashboards HTML y datos crudos: [performance/results/](performance/results/) | k6 (20 %) |
| 5 | **Workflow(s) CI/CD y evidencia de ejecuciones exitosas y fallidas** | Workflows: [ci.yml](.github/workflows/ci.yml) (6 Quality Gates y deploy) · [performance.yml](.github/workflows/performance.yml) (load programado, stress bajo demanda)<br>Evidencia: [ejecución aprobada](#pipeline-aprobado) · [ejecuciones bloqueadas (3 razones)](#bloqueos-tres-razones-distintas) · [rama protegida](#protección-de-la-rama-main) · [deploy verificado](#despliegue-continuo) · [historial en Actions](https://github.com/jchoqueb/qa_final/actions) | CI/CD (15 %) |
| 6 | **README con instrucciones para instalar, ejecutar pruebas y reproducir resultados** | Este archivo: [Instalación](#instalación) · [Ejecutar la aplicación](#ejecutar-la-aplicación) · [Ejecutar las pruebas](#ejecutar-las-pruebas) · [Reproducir rendimiento (k6)](#pruebas-de-rendimiento-k6) | README y presentación (5 %) |
| 7 | **Presentación o demostración técnica** | Guion de la defensa: [docs/presentacion.md](docs/presentacion.md) · Demo en línea: [qa-final.onrender.com](https://qa-final.onrender.com/) | README y presentación (5 %) |

Complementos: [registro de defectos](docs/defectos.md) (5 defectos, cada uno reproducido por una prueba) y [despliegue continuo verificado](#despliegue-continuo).

**Recorrido sugerido (≈ 15 minutos):** [Resultados en una mirada](#resultados-en-una-mirada) → Test Strategy [§4](docs/test-strategy.md#4-análisis-de-riesgos) y [§11](docs/test-strategy.md#11-matriz-de-trazabilidad) → [Evidencias](#evidencias) → Informe k6 [§4](docs/informe-k6.md#4-resultados) y [§5](docs/informe-k6.md#5-análisis). Para reproducir todo en local (≈ 1 min): `npm ci`, `npx playwright install chromium`, `npm test`.

### Casos exigidos por el enunciado → prueba

| Enunciado | Caso exigido | Prueba | Archivo |
|---|---|---|---|
| 5.2 Integración | Reserva exitosa | IT-01 | [booking-inventory.test.js](tests/integration/booking-inventory.test.js) |
| | Habitación no disponible | IT-02 | [booking-inventory.test.js](tests/integration/booking-inventory.test.js) |
| | Habitación inexistente | IT-03 | [booking-inventory.test.js](tests/integration/booking-inventory.test.js) |
| | Datos inválidos sin invocar Inventory | IT-04 | [booking-inventory-failures.test.js](tests/integration/booking-inventory-failures.test.js) |
| | Fallo de Inventory API | IT-05 | [booking-inventory-failures.test.js](tests/integration/booking-inventory-failures.test.js) |
| | *Valorado:* concurrencia y doble intento | IT-07, IT-01 | [booking-inventory.test.js](tests/integration/booking-inventory.test.js) |
| 5.3 Contrato | Disponibilidad exitosa (200) | CT-01, CT-02 | [consumidor](tests/contract/consumer/booking-inventory.pact.test.js) · [proveedor](tests/contract/provider/inventory.pact.verify.test.js) |
| | Habitación inexistente (404) | CT-03 | ídem |
| | Conflicto al reservar (409) | CT-05 | ídem |
| | Reserva de inventario exitosa (200) | CT-04 | ídem |
| | Estructura estable del error del proveedor | CT-06 | ídem |
| 5.4 UI | Carga y muestra habitaciones | UI-01 | [reserva360.spec.js](tests/ui/reserva360.spec.js) |
| | Habitación no disponible no seleccionable | UI-02 | ídem |
| | Reserva válida con confirmación | UI-03 | ídem |
| | Validación de solicitud inválida | UI-04 | ídem |
| | Estado y listado tras reservar | UI-05 | ídem |
| 5.5 k6 | Smoke · Load · Stress · Spike | PERF-01…04 | [smoke](performance/scenarios/smoke.js) · [load](performance/scenarios/load.js) · [stress](performance/scenarios/stress.js) · [spike](performance/scenarios/spike.js) |
| | Thresholds y métricas exigidas | QG-5 | [Informe §3.3](docs/informe-k6.md#33-métricas-y-thresholds) |
| 5.6 CI/CD | PR y push a `main`; suites; Quality Gates; artifacts | QG-1…QG-5 | [ci.yml](.github/workflows/ci.yml) |
| | Smoke en PR · load en `main`/programado · stress bajo demanda | QG-5, QG-6 | [ci.yml](.github/workflows/ci.yml) · [performance.yml](.github/workflows/performance.yml) |
| | Deploy solo tras superar los controles | Deploy | [Despliegue continuo](#despliegue-continuo) |

---

## Resultados en una mirada

| Nivel | Herramienta | Pruebas (casos) | Resultado |
|---|---|---|---|
| Unitario (solo riesgos Críticos y Altos) | Jest | 7 (10 casos) | ✅ todas aprobadas en < 1 s |
| Integración Booking ↔ Inventory | Jest | 10 (40 casos) | ✅ todas aprobadas |
| Contrato consumidor/proveedor | Pact | 6 interacciones y la verificación del proveedor | ✅ contrato verificado |
| UI end-to-end | Playwright | 7 (12 casos) | ✅ todas aprobadas |
| Rendimiento | k6 | Smoke, Load, Stress, Spike y Breakpoint | ✅ todos los thresholds · 0 % errores en > 130 000 solicitudes |
| Pipeline CI/CD | GitHub Actions | 6 Quality Gates y deploy | ✅ bloqueo verificado ante fallos funcionales, de contrato y de rendimiento · rama protegida · deploy verificado en Render |

**Una prueba = un escenario identificado** (UT-xx, IT-xx, CT-xx, UI-xx); los **casos** son sus ejecuciones concretas (por ejemplo, cada fila de una tabla de datos inválidos). En total: **30 pruebas y 69 casos**. Los reportes JUnit y la tabla del Quality Gate cuentan casos.

**5 defectos reales encontrados**, entre ellos un **XSS almacenado (crítico)** y la **falta de timeout entre servicios**. Detalle en [docs/defectos.md](docs/defectos.md).

**Cuello de botella identificado:** el gateway (saturación de CPU desde ≈ 200–250 req/s; multiplica por ≈ 5 la latencia de una consulta). Detalle en [docs/informe-k6.md](docs/informe-k6.md).

**Recomendación:** no liberar a producción hasta corregir DEF-05, DEF-02 y DEF-03; escalar el gateway y paginar el listado de habitaciones.

---

## Niveles de prueba

| Nivel | Qué verifica | Ejemplo | Dónde |
|---|---|---|---|
| **Unitario** (selectivo) | El cliente HTTP de Booking hacia Inventory, aislado con `fetch` simulado: solo lógica de riesgo Crítico o Alto | UT-06: ninguna llamada define timeout (DEF-02) | [tests/unit/](tests/unit/) |
| **Integración** | Booking e Inventory como procesos reales (o con un stub de Inventory para simular caídas, latencia y respuestas corruptas) | IT-07: de 5 reservas simultáneas, solo una se confirma | [tests/integration/](tests/integration/) |
| **Contrato** | Que Inventory cumple lo que Booking espera de su API (Pact) | CT-01: para R101 responde `available: true` y `checkedAt` con formato ISO-8601 | [tests/contract/](tests/contract/) |
| **UI** | Los flujos del usuario en el navegador (Playwright) | UI-07: un nombre con HTML se ejecuta como código (DEF-05) | [tests/ui/](tests/ui/) |
| **Rendimiento** | Latencia, errores y throughput bajo carga (k6) | Breakpoint: el gateway satura la CPU antes que los servicios | [performance/](performance/) |

Las unitarias se limitan a la única pieza con lógica aislable y riesgo alto; el resto del riesgo está en la colaboración entre servicios, por eso la base de la estrategia es la integración y el contrato ([Test Strategy §5](docs/test-strategy.md#5-enfoque-por-nivel-de-prueba)).

---

## Documentación

| Documento | Contenido |
|---|---|
| [Test Strategy](docs/test-strategy.md) | Alcance, análisis de riesgos (FMEA), enfoque por nivel, herramientas, datos, criterios, Quality Gates, trazabilidad, resultados y conclusiones |
| [Informe de rendimiento](docs/informe-k6.md) | Diseño de la carga, resultados, thresholds, cuellos de botella y recomendaciones |
| [Registro de defectos](docs/defectos.md) | DEF-01 a DEF-05 con pasos, resultado esperado/obtenido, causa e impacto |
| [Guion de la presentación](docs/presentacion.md) | Agenda con tiempos, diapositivas sugeridas, guion por bloque, cifras clave y preguntas frecuentes |
| [Guía para el revisor](#guía-para-el-revisor) | Los 7 entregables finales, dónde están y cada caso exigido |
| [Evidencias](#evidencias) | Capturas del pipeline: ejecuciones aprobadas y bloqueadas, protección de rama y despliegue |

---

## Arquitectura

```mermaid
flowchart LR
    U[Navegador] -->|:3000| G[Gateway y Frontend]
    G -->|/api/inventory/*| I[Inventory API :4001]
    G -->|/api/bookings/*| B[Booking API :4002]
    B -->|consulta y bloquea habitación| I
```

| Componente | Responsabilidad | Puerto |
|---|---|---|
| Frontend y Gateway (`src/gateway.js`, `public/`) | Interfaz web y enrutamiento | 3000 |
| Inventory API (`src/inventory.js`) | Habitaciones, disponibilidad y bloqueo | 4001 |
| Booking API (`src/booking.js`) | Validación y registro de reservas; consume Inventory | 4002 |

Datos iniciales en memoria: **R101** y **R102** disponibles, **R103** no disponible. Se restablecen al reiniciar.

---

## Requisitos

- **Node.js 20 o superior** (CI usa Node.js 22)
- **npm**
- **k6** solo para las pruebas de rendimiento ([instalación](https://grafana.com/docs/k6/latest/set-up/install-k6/); en Windows: `winget install k6 --source winget`)

## Instalación

```bash
git clone https://github.com/jchoqueb/qa_final.git
cd qa_final
npm ci                                  # instalación reproducible desde package-lock.json
npx playwright install chromium         # navegador para las pruebas UI
```

## Ejecutar la aplicación

```bash
npm start          # modo normal → http://localhost:3000
npm run start:test # modo pruebas: habilita los hooks /__test/* (reset y seed de datos)
```

Para usar otro puerto en el gateway: `PORT=3100 npm start` (PowerShell: `$env:PORT="3100"; npm start`).

---

## Ejecutar las pruebas

Las suites de integración, contrato y UI **levantan los servicios automáticamente** en puertos dedicados; no es necesario iniciar la aplicación antes.

| Comando | Qué ejecuta | Duración aprox. |
|---|---|---|
| `npm run validate` | Análisis estático (ESLint) | 5 s |
| `npm run test:unit` | 7 pruebas unitarias (10 casos) del cliente Booking → Inventory | 1 s |
| `npm run test:integration` | 10 pruebas de integración (40 casos) | 10 s |
| `npm run test:contract` | Pact: genera el contrato (consumidor) y lo verifica (proveedor) | 10 s |
| `npm run test:ui` | 7 pruebas UI (12 casos) con Playwright | 25 s |
| `npm test` | Unitario, integración, contrato y UI | 50 s |

**Reportes generados:**
- JUnit de cada suite: `artifacts/junit/*.xml`
- Contrato Pact: `pacts/BookingAPI-InventoryAPI.json`
- Reporte visual de Playwright: `npx playwright show-report`

### Pruebas de rendimiento (k6)

Requieren la aplicación en **modo pruebas** en otra terminal:

```bash
# Terminal 1
npm run start:test

# Terminal 2
npm run perf:smoke        # 1 VU · 1 min
npm run perf:load         # hasta 20 VUs · 6 min
npm run perf:stress       # 10 → 60 VUs · 9 min
npm run perf:spike        # pico a 40 VUs · 3,5 min
npm run perf:breakpoint   # tasa creciente hasta ≈ 600 req/s · 6 min
```

Si el gateway no está en el puerto 3000: `k6 run -e BASE_URL=http://127.0.0.1:3100 performance/scenarios/smoke.js`.

Cada escenario genera en `performance/results/` un resumen (`*-summary.txt`), los datos completos (`*-summary.json`) y un **dashboard con gráficas** (`*-report.html`, abrir en el navegador). Los resultados de la ejecución de referencia están versionados en esa carpeta.

---

## Pipeline CI/CD

Definido en [.github/workflows/ci.yml](.github/workflows/ci.yml). Se ejecuta en cada **pull request hacia `main`** y en cada **push a `main`**.

```mermaid
flowchart LR
    V[QG-1 Validación y unitarias] --> IT[QG-2 Integración]
    V --> CC[QG-3 Contrato consumidor]
    CC -->|pact| CP[QG-3 Contrato proveedor]
    IT --> UI[QG-4 UI]
    CP --> UI
    UI --> PS[QG-5 Smoke k6]
    PS --> QG{Quality Gate}
    QG -->|solo push a main| D[Deploy a Render y smoke]
```

| Gate | Condición |
|---|---|
| QG-1 | `npm ci` y ESLint sin errores; 100 % de las pruebas unitarias |
| QG-2 | 100 % de las pruebas de integración |
| QG-3 | Contrato generado y verificado contra el proveedor real |
| QG-4 | 100 % de las pruebas UI |
| QG-5 | Smoke k6: `http_req_failed < 1 %`, `checks > 99 %`, p95 consultas < 800 ms, p95 reserva < 1500 ms |

- El job **Quality Gate** consolida los resultados, publica una tabla en el resumen de la ejecución y es el **check obligatorio** de la rama `main`.
- Cada job publica sus reportes como **artifacts** (JUnit, pact, reporte Playwright con trazas, resultados k6, log de la aplicación).
- **Deploy continuo:** en cada push a `main` que aprueba el Quality Gate, el pipeline ordena el despliegue a Render mediante un *deploy hook* (secreto `RENDER_DEPLOY_HOOK`; Auto-Deploy de Render desactivado). Luego, [scripts/post-deploy-smoke.js](scripts/post-deploy-smoke.js) espera a que la URL pública ejecute **el mismo commit** (`/api/version`) y verifica la interfaz, el gateway, Inventory, Booking y que los hooks `/__test/*` **no** existan en el ambiente.
- [.github/workflows/performance.yml](.github/workflows/performance.yml): **Load** en cada push a `main` y todas las noches; **Stress, Spike y Breakpoint** bajo demanda (*Actions → Reserva360 Performance → Run workflow*).

---

## Evidencias

Todas las capturas están en [docs/evidencias/](docs/evidencias/) y las ejecuciones completas, en la pestaña [Actions](https://github.com/jchoqueb/qa_final/actions).

| Qué se demuestra | Ejecución | Captura |
|---|---|---|
| Pipeline completo aprobado, con unitarias y deploy verificado | Push a `main` | 10, 11 |
| Bloqueo por fallo funcional | [PR #1](https://github.com/jchoqueb/qa_final/pull/1) · Booking acepta 31 noches → QG-2 Integración | 04, 04b |
| Bloqueo por ruptura de contrato | [PR #3](https://github.com/jchoqueb/qa_final/pull/3) · Inventory renombra `available` → QG-3 Contrato | 05, 05b |
| Bloqueo por rendimiento (las suites funcionales pasan) | [PR #2](https://github.com/jchoqueb/qa_final/pull/2) · 2 s adicionales al registrar una reserva → QG-5 Smoke k6 | 06, 06b |
| Merge bloqueado por la protección de `main` | PR #2 | 07, 08a–08d |
| Deploy omitido en un pull request | PR #6 | 10a |
| Load en CI y ejecución nocturna programada | Workflow `Reserva360 Performance` | 01b, 09 |

Los PR #1, #2 y #3 son demostraciones con defectos intencionales y se cerraron sin integrar.

### Pipeline aprobado

Los 8 jobs en verde: QG-1 con las pruebas unitarias, integración y contrato en paralelo, UI, smoke de k6, Quality Gate y deploy a Render.

![Pipeline en main con deploy a Render](docs/evidencias/10-deploy-render-grafo.png)

![Quality Gate con unitarias](docs/evidencias/11-quality-gate-con-unitarias.png)

### Bloqueos: tres razones distintas

**PR #1 – fallo funcional:** QG-2 Integración falla; UI, smoke y deploy se omiten.

![PR #1: falla la integración](docs/evidencias/04-pr1-falla-integracion-grafo.png)

![PR #1: tabla del Quality Gate](docs/evidencias/04b-pr1-quality-gate-resumen.png)

**PR #3 – ruptura de contrato:** falla la verificación del proveedor (QG-3) y también la integración, porque Booking deja de entender la respuesta de Inventory.

![PR #3: falla el contrato](docs/evidencias/05-pr3-rompe-contrato-grafo.png)

![PR #3: tabla del Quality Gate](docs/evidencias/05b-pr3-quality-gate-resumen.png)

**PR #2 – regresión de rendimiento:** validación, integración, contrato y UI pasan; **solo el smoke de k6 (QG-5) falla** y el Quality Gate bloquea el cambio. Las consultas siguen en p95 4,2 ms, pero la creación de reserva sube a p95 ≈ 2,04 s y se incumplen los dos thresholds del flujo de reserva.

![PR #2: falla el smoke de rendimiento](docs/evidencias/06-pr2-regresion-rendimiento-grafo.png)

![PR #2: thresholds incumplidos en el smoke](docs/evidencias/06b-pr2-smoke-falla.png)

### Protección de la rama `main`

PR obligatorio (sin push directo), check **`Quality Gate`** requerido y sin excepción para administradores. Todo cambio sigue el flujo *rama → PR → Quality Gate ✅ → merge*. En el PR #2, aunque 5 checks pasan, fallan QG-5 y Quality Gate, y el botón *Merge pull request* queda deshabilitado.

![PR #2: merge bloqueado](docs/evidencias/07-pr2-merge-bloqueado.png)

![Quality Gate como check requerido](docs/evidencias/08c-proteccion-rama-quality-gate-requerido.png)

<details>
<summary>Resto de la configuración de la regla (08a, 08b, 08d)</summary>

![Regla de protección de main](docs/evidencias/08a-proteccion-rama-lista.png)

![PR obligatorio antes del merge](docs/evidencias/08b-proteccion-rama-pr-requerido.png)

![Sin bypass para administradores](docs/evidencias/08d-proteccion-rama-sin-bypass.png)

</details>

### Despliegue continuo

En `main`, después del Quality Gate, el job *Deploy · demo (Render)* ordena el despliegue y verifica la URL pública: Render ejecuta exactamente el commit aprobado (`GET /api/version`). En un pull request el deploy se omite por diseño: nada sin integrar llega al ambiente.

![PR #6: deploy omitido en el pull request](docs/evidencias/10a-pr6-deploy-omitido-en-pr.png)

![Demo desplegada en Render](docs/evidencias/10c-demo-render.png)

### Rendimiento en CI

**Load en CI** (workflow `Reserva360 Performance`, push a `main`): 5/5 thresholds cumplidos, mismo volumen que en local (±2 %).

![Load en CI](docs/evidencias/09-ci-load-resumen.png)

El primer run de la lista (*Reserva360 Performance #4: Scheduled*) es la ejecución nocturna automática del escenario Load.

![Ejecuciones del pipeline](docs/evidencias/01b-actions-ejecuciones-con-programado.png)

---

## Estructura del repositorio

```
├── src/                         Aplicación (gateway, inventory, booking)
│   ├── inventory-client.js      Cliente Booking → Inventory (extraído para Pact)
│   └── test-hooks.js            Hooks /__test/* (solo con TEST_MODE=true)
├── public/                      Frontend
├── tests/
│   ├── support/                 Gestión de procesos, stub de Inventory, cliente HTTP
│   ├── unit/                    Jest: 7 pruebas / 10 casos (cliente HTTP, riesgos Críticos y Altos)
│   ├── integration/             Jest: 10 pruebas / 40 casos
│   ├── contract/consumer|provider  Pact
│   └── ui/                      Playwright: fixtures (Page Object) y escenarios
├── performance/
│   ├── lib/                     Configuración, flujos, thresholds, resumen
│   ├── scenarios/               smoke, load, stress, spike, breakpoint
│   └── results/                 Resultados de la ejecución de referencia
├── scripts/
│   ├── ci-summary.js            Evaluación del Quality Gate en CI
│   └── post-deploy-smoke.js     Verificación del ambiente desplegado
├── .github/workflows/           ci.yml, performance.yml
└── docs/                        Estrategia, informe k6, defectos, presentación, evidencias
```

---

## Decisiones técnicas destacadas

- **Hooks de datos con `TEST_MODE`** (`src/test-hooks.js`): reset y seed del estado en memoria para pruebas independientes y deterministas. En ejecución normal no existen (404).
- **Stub de Inventory** en integración para simular caídas, latencia y respuestas corruptas, y para verificar qué llamadas realiza Booking.
- **Defectos como pruebas ejecutables:** `test.failing` (Jest) y `test.fail` (Playwright) describen el comportamiento correcto; avisarán cuando el defecto se corrija.
- **Unitarias selectivas:** solo para la lógica aislable de riesgos Críticos y Altos (el cliente HTTP de Booking: R-01, R-02, R-04), con `fetch` simulado. Señalan la causa exacta de DEF-02 y DEF-03 en menos de 1 s.
- **Validación de las propias pruebas:** mutaciones intencionales del código para confirmar que las suites detectan regresiones.
- **Medición por salto en k6:** la misma consulta vía gateway y directa a Inventory para aislar el costo del gateway.
- **Deploy verificado, no solo ordenado:** el pipeline confirma que la URL pública ejecuta el commit aprobado (`/api/version`) antes de ejecutar el smoke, y rechaza configuraciones inválidas del ambiente en lugar de reportarlas como éxito.

---

## Referencia de la API

### Inventory API (:4001)
| Método | Endpoint | Comportamiento |
|---|---|---|
| GET | `/health` | Estado del servicio |
| GET | `/rooms` | Lista habitaciones |
| GET | `/rooms/:id` | Detalle; 404 si no existe |
| GET | `/rooms/:id/availability` | `{roomId, available, checkedAt}`; 404 si no existe |
| POST | `/rooms/:id/reserve` | Bloquea la habitación; 409 si no está disponible |

### Booking API (:4002)
| Método | Endpoint | Comportamiento |
|---|---|---|
| GET | `/health` | Estado del servicio |
| GET | `/bookings` | Lista reservas |
| POST | `/bookings` | `{customerName, roomId, nights (1-30)}` → 201 `CONFIRMED`. Errores: 400 `VALIDATION_ERROR`, 404 `ROOM_NOT_FOUND`, 409 `ROOM_UNAVAILABLE`, 503 `INVENTORY_SERVICE_UNAVAILABLE` |

### Gateway (:3000)
`GET /api/health` · `GET /api/version` (commit desplegado) · `/api/inventory/rooms[/:id[/availability|/reserve]]` · `/api/bookings/bookings`

### Hooks de prueba (solo `TEST_MODE=true`)
`POST /__test/reset` (Inventory y Booking) · `POST /__test/seed {"count": N}` (Inventory)

---

> Aplicación académica con almacenamiento en memoria. No usar con datos reales ni ejecutar pruebas de carga contra servicios compartidos o productivos.
