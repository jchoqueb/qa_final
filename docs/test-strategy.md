# Test Strategy – Reserva360

| Campo | Valor |
|---|---|
| Proyecto | Reserva360 – Estrategia integral de aseguramiento de calidad |
| Módulo | QA Automation y Estrategias de Testing Modernas – Proyecto final (Semana 8) |
| Versión del documento | 1.0 (borrador inicial; la sección 12 se completa con los resultados) |
| Repositorio | https://github.com/jchoqueb/qa_final |
| Equipo | _[Completar con nombres de integrantes]_ |

---

## 1. Objetivo

Definir cómo se evaluará la calidad de Reserva360 en los niveles de **integración, contrato, interfaz de usuario y rendimiento**, y cómo esos controles se automatizan en un pipeline CI/CD que **bloquea la entrega** cuando no se cumplen los Quality Gates.

La estrategia está guiada por riesgos: cada prueba existe porque mitiga un riesgo identificado (sección 4), y cada Quality Gate indica qué riesgos protege (sección 10). La trazabilidad completa se encuentra en la sección 11.

---

## 2. Descripción del sistema

### 2.1 Arquitectura

Reserva360 es una aplicación distribuida compuesta por tres procesos Node.js/Express independientes:

| Componente | Responsabilidad | Puerto |
|---|---|---|
| Frontend + Gateway | Sirve la interfaz web y enruta las solicitudes del navegador a los servicios | 3000 |
| Inventory API | Habitaciones, disponibilidad y bloqueo de una habitación | 4001 |
| Booking API | Valida y registra reservas; consume Inventory API | 4002 |

```mermaid
flowchart LR
    U[Navegador] -->|HTTP :3000| G[Gateway + Frontend]
    G -->|/api/inventory/*| I[Inventory API :4001]
    G -->|/api/bookings/*| B[Booking API :4002]
    B -->|GET /rooms/:id/availability<br/>POST /rooms/:id/reserve| I
```

### 2.2 Flujo crítico: creación de una reserva

```mermaid
sequenceDiagram
    participant UI as Navegador
    participant GW as Gateway
    participant BK as Booking API
    participant INV as Inventory API
    UI->>GW: POST /api/bookings/bookings
    GW->>BK: POST /bookings
    BK->>BK: Validar customerName, roomId, nights (1-30)
    alt datos inválidos
        BK-->>UI: 400 VALIDATION_ERROR
    end
    BK->>INV: GET /rooms/:id/availability
    alt no existe
        INV-->>BK: 404 ROOM_NOT_FOUND (se propaga)
    else no disponible
        BK-->>UI: 409 ROOM_UNAVAILABLE
    end
    BK->>INV: POST /rooms/:id/reserve
    INV-->>BK: 200 {reserved:true, status:"HELD"} | 409
    BK->>BK: Registrar reserva CONFIRMED
    BK-->>UI: 201 {data: booking}
    Note over BK,INV: Si Inventory no responde → 503 INVENTORY_SERVICE_UNAVAILABLE
```

### 2.3 Contratos de interfaz relevantes (Booking → Inventory)

| Operación | Respuestas | Estructura |
|---|---|---|
| `GET /rooms/:id/availability` | 200 / 404 | `{roomId, available, checkedAt}` · `{error:{code, message}}` |
| `POST /rooms/:id/reserve` | 200 / 404 / 409 | `{roomId, reserved, status}` · `{error:{code, message}}` |

Booking **reenvía sin transformar** el cuerpo de error de Inventory (404 y errores de reserva), por lo que la estructura de error del proveedor forma parte del contrato público del consumidor.

### 2.4 Datos iniciales

| Habitación | Nombre | Disponible |
|---|---|---|
| R101 | Suite Andina | Sí |
| R102 | Habitación Ejecutiva | Sí |
| R103 | Habitación Familiar | No |

Los datos se mantienen **en memoria** y se restablecen al reiniciar los procesos.

---

## 3. Alcance

### 3.1 Dentro del alcance

| Área | Qué se valida |
|---|---|
| Integración Booking ↔ Inventory | Reserva exitosa, no disponible, inexistente, validación, fallos y latencia del proveedor, concurrencia y consistencia de estado |
| Contrato consumidor/proveedor | Método, ruta, parámetros, códigos HTTP, estructura y tipos de request/response, campos obligatorios y estructura de error |
| Interfaz de usuario | Carga de habitaciones, restricciones de selección, reserva completa, validaciones, actualización del estado tras reservar, comportamiento ante servicio no disponible |
| Rendimiento | Tiempos de respuesta, tasa de errores y throughput de consulta y reserva en escenarios smoke, load, stress y spike |
| Pipeline CI/CD | Ejecución automática de todas las suites, Quality Gates bloqueantes y publicación de evidencias |
| Análisis estático | Reglas ESLint sobre servicios, frontend, pruebas y scripts k6 |

### 3.2 Fuera del alcance

| Elemento | Justificación |
|---|---|
| Autenticación y autorización | La aplicación no implementa usuarios ni permisos |
| Persistencia y recuperación de datos | El almacenamiento es en memoria por diseño didáctico |
| Pruebas unitarias de funciones internas | Los servicios no exponen módulos internos; el valor está en la colaboración entre servicios. La lógica de validación se cubre desde la API (integración) |
| Compatibilidad multi-navegador completa | Se usa Chromium como navegador de referencia; el riesgo de incompatibilidad es bajo (HTML/JS estándar sin frameworks) |
| Pentesting / auditoría de seguridad formal | Fuera del objetivo del módulo. Los hallazgos de seguridad evidentes (p. ej. XSS) sí se documentan como defectos |
| Capacidad productiva real | Las pruebas de carga se ejecutan en un entorno de laboratorio; sus resultados no constituyen una garantía de capacidad productiva |
| Accesibilidad (WCAG) completa | Fuera de alcance; se aprovechan roles y etiquetas accesibles como selectores, lo que aporta una verificación indirecta |

---

## 4. Análisis de riesgos

### 4.1 Escala

- **Probabilidad (P):** 1 = baja · 2 = media · 3 = alta
- **Impacto (I):** 1 = menor · 2 = moderado (funcionalidad degradada) · 3 = severo (pérdida de reservas, datos inconsistentes, servicio caído o vulnerabilidad)
- **Exposición = P × I** → 7–9 **Crítica** · 5–6 **Alta** · 3–4 **Media** · 1–2 **Baja**

### 4.2 Riesgos priorizados

| ID | Riesgo | Evidencia en el código | P | I | Exp. | Prioridad | Mitigación |
|---|---|---|---|---|---|---|---|
| R-01 | **Inventory lento o caído bloquea o rompe la creación de reservas** | Booking invoca Inventory con `fetch` **sin timeout**; un proveedor lento deja la solicitud colgada indefinidamente | 3 | 3 | 9 | Crítica | IT-05, IT-08, UI-06, PERF-03 |
| R-02 | **Ruptura de contrato entre Booking e Inventory** | Booking depende de `available` (boolean) y reenvía el cuerpo de error de Inventory sin transformarlo | 2 | 3 | 6 | Alta | CT-01…CT-06 en pipeline (QG-3) |
| R-03 | **Doble reserva de una misma habitación** por solicitudes concurrentes | El flujo consulta disponibilidad y luego reserva en dos llamadas separadas (ventana check-then-act) | 2 | 3 | 6 | Alta | IT-07, PERF-02/03 (sin 201 duplicados) |
| R-04 | **Estado inconsistente entre servicios**: habitación bloqueada en Inventory sin reserva registrada en Booking | Si `/reserve` responde con éxito pero su cuerpo no puede procesarse, Booking responde 503 y no revierte el bloqueo | 2 | 3 | 6 | Alta | IT-06 |
| R-05 | **Validaciones inconsistentes entre UI y API** | La UI exige `minlength=2`; la API acepta 1 carácter. Un nombre de solo espacios supera la validación HTML pero la API lo rechaza | 3 | 2 | 6 | Alta | IT-04, UI-04 |
| R-06 | **XSS almacenado** en el listado de reservas | `public/app.js` inserta `customerName` con `innerHTML` sin escapar | 2 | 3 | 6 | Alta | UI-07 |
| R-07 | **Degradación del rendimiento bajo carga** | Cada reserva implica 2 llamadas HTTP encadenadas más el salto del gateway | 2 | 2 | 4 | Media | PERF-01…PERF-04 (QG-5, QG-6) |
| R-08 | **Pruebas no deterministas** por estado compartido en memoria | Solo 2 habitaciones disponibles; cada reserva altera el estado global | 3 | 2 | 6 | Alta | Hooks `TEST_MODE` (reset/seed), ejecución serial |
| R-09 | **Enrutamiento incorrecto del gateway** | El gateway intenta reasignar `req.path`, propiedad de solo lectura en Express | 2 | 1 | 2 | Baja | IT-09 |

### 4.3 Mapa de calor

| | Impacto 1 | Impacto 2 | Impacto 3 |
|---|---|---|---|
| **P = 3** | | R-05, R-08 | **R-01** |
| **P = 2** | R-09 | R-07 | R-02, R-03, R-04, R-06 |
| **P = 1** | | | |

La prioridad determina el orden de implementación y la profundidad de las pruebas: los riesgos Crítico y Altos tienen cobertura en al menos un nivel bloqueante del pipeline.

---

## 5. Enfoque por nivel de prueba

La distribución sigue el principio de la pirámide de pruebas: más verificaciones en los niveles rápidos y estables (integración, contrato) y menos, pero representativas, en los niveles costosos (UI, rendimiento). Cada nivel tiene una responsabilidad explícita para **evitar duplicación**.

```mermaid
flowchart TB
    P["Rendimiento (k6) · 4 escenarios<br/>¿Responde dentro de objetivo bajo carga?"]
    U["UI (Playwright) · 7 escenarios<br/>¿El usuario completa los flujos críticos?"]
    C["Contrato (Pact) · 6 interacciones<br/>¿Las interfaces entre servicios son compatibles?"]
    I["Integración (Jest) · 9 escenarios<br/>¿Booking e Inventory colaboran correctamente?"]
    S["Análisis estático (ESLint)"]
    P --- U --- C --- I --- S
```

### 5.1 Integración

**Qué se prueba:** el comportamiento conjunto de Booking API e Inventory API, incluidos los efectos secundarios sobre el estado de ambos servicios.

**Qué no se prueba aquí:** la presentación en pantalla (UI) ni la forma exacta del contrato (contrato).

**Enfoque técnico:**
- Los servicios se levantan como procesos reales con `TEST_MODE=true`.
- Para los casos de fallo y de "no invocación" se reemplaza Inventory por un **stub HTTP controlado por la prueba** (vía la variable `INVENTORY_URL`), que registra las llamadas recibidas y simula errores o latencia.
- Las aserciones verifican **efectos**, no solo códigos HTTP: tras cada operación se consulta el estado de Inventory y el listado de Booking.

| ID | Escenario | Resultado esperado | Riesgo |
|---|---|---|---|
| IT-01 | Reserva exitosa de habitación disponible | 201, `status: CONFIRMED`; la habitación pasa a `available:false`; la reserva aparece en `GET /bookings` | R-03 |
| IT-02 | Habitación no disponible (R103) | 409 `ROOM_UNAVAILABLE`; no se crea reserva; inventario sin cambios | R-03 |
| IT-03 | Habitación inexistente (R999) | 404 `ROOM_NOT_FOUND` propagado de forma controlada; no se crea reserva | R-02 |
| IT-04 | Datos inválidos (tabla: nombre vacío, solo espacios, nights 0 / 31 / decimal / texto, roomId no string) | 400 `VALIDATION_ERROR`; **el stub de Inventory no recibe ninguna llamada** | R-05 |
| IT-05 | Inventory no disponible (conexión rechazada) | 503 `INVENTORY_SERVICE_UNAVAILABLE`; no se crea reserva | R-01 |
| IT-06 | Inventory responde a `/reserve` con un cuerpo no procesable | Respuesta distinta de 201; se verifica si la habitación queda bloqueada sin reserva (consistencia) | R-04 |
| IT-07 | Dos solicitudes concurrentes sobre la misma habitación | Exactamente una 201 y una 409; una sola reserva registrada | R-03 |
| IT-08 | Inventory responde con latencia elevada | Booking debería responder de forma controlada dentro de un tiempo acotado | R-01 |
| IT-09 | Rutas del gateway hacia ambos servicios | Las rutas documentadas responden con el código del servicio destino | R-09 |

### 5.2 Contrato

**Qué se prueba:** que las expectativas de Booking (consumidor) sobre Inventory (proveedor) estén documentadas en un contrato ejecutable y que el proveedor real las cumpla.

**Qué no se prueba aquí:** la lógica de negocio ni el flujo completo; solo la compatibilidad de la interfaz.

**Herramienta:** Pact (contratos dirigidos por el consumidor).
- **Consumidor:** Booking se ejecuta apuntando al mock server de Pact; las interacciones generan el archivo de contrato (pact).
- **Proveedor:** el pact se verifica contra Inventory real. Los *provider states* se preparan con el hook `POST /__test/reset`.
- Se usan **matchers de tipo y formato** (`like`, `boolean`, `regex` para fechas ISO-8601), de modo que el contrato valida estructura y tipos sin acoplarse a valores concretos.

| ID | Provider state | Request | Response esperada |
|---|---|---|---|
| CT-01 | R101 disponible | `GET /rooms/R101/availability` | 200 `{roomId: string, available: true, checkedAt: ISO-8601}` |
| CT-02 | R103 no disponible | `GET /rooms/R103/availability` | 200 `{roomId, available: false, checkedAt}` |
| CT-03 | R999 no existe | `GET /rooms/R999/availability` | 404 `{error:{code:"ROOM_NOT_FOUND", message: string}}` |
| CT-04 | R101 disponible | `POST /rooms/R101/reserve` | 200 `{roomId, reserved: true, status: "HELD"}` |
| CT-05 | R103 no disponible | `POST /rooms/R103/reserve` | 409 `{error:{code:"ROOM_UNAVAILABLE", message}}` |
| CT-06 | R999 no existe | `POST /rooms/R999/reserve` | 404 `{error:{code, message}}` – estructura de error estable |

**Validación del gate:** se demostrará con una rama que introduce un cambio incompatible en el proveedor (p. ej. renombrar `available`) y cuya verificación falla en el pipeline.

### 5.3 Interfaz de usuario

**Qué se prueba:** los flujos críticos tal como los experimenta el usuario en el navegador, incluido el gateway.

**Qué no se prueba aquí:** combinaciones exhaustivas de validación (cubiertas en IT-04) ni casos de concurrencia.

**Enfoque técnico:**
- Selectores accesibles y mantenibles: `getByLabel`, `getByRole` (`button`, `status`, `article`), evitando selectores CSS frágiles.
- Aserciones *web-first* con espera automática; **sin esperas fijas**.
- Reset de datos antes de cada prueba; ejecución serial (`workers: 1`) por el estado compartido en memoria.
- Evidencias: reporte HTML, capturas y trazas en caso de fallo.

| ID | Escenario | Resultado esperado | Riesgo |
|---|---|---|---|
| UI-01 | Carga inicial | Estado "Servicios operativos"; 3 habitaciones; R101 y R102 marcadas como disponibles | R-01 |
| UI-02 | Habitación no disponible | R103 muestra "No disponible" y **no figura** entre las opciones seleccionables | R-03 |
| UI-03 | Reserva válida | Mensaje "Reserva B0001 confirmada correctamente." | R-03 |
| UI-04 | Validación de datos inválidos o incompletos | Campos vacíos bloqueados por el formulario; un nombre de solo espacios muestra el mensaje de validación devuelto por la API | R-05 |
| UI-05 | Estado tras reservar | La habitación desaparece de las opciones, su tarjeta cambia a "No disponible" y la reserva aparece en el listado | R-03 |
| UI-06 | Servicio no disponible | La interfaz informa "Servicio no disponible" sin quedar en un estado inconsistente | R-01 |
| UI-07 | Nombre con contenido HTML/JS | El nombre se muestra como texto y no se ejecuta código | R-06 |

### 5.4 Rendimiento

**Qué se prueba:** tiempos de respuesta, errores y throughput de los flujos de **consulta** (`GET /api/inventory/rooms`) y **reserva** (`POST /api/bookings/bookings`) a través del gateway, medidos por separado mediante *tags*.

**Herramienta:** k6. Los datos se preparan en `setup()` con `POST /__test/seed`, de modo que cada iteración reserva una habitación distinta y se mide el flujo real de creación (no respuestas 409 por agotamiento).

| ID | Escenario | Perfil de carga | Propósito | Ejecución |
|---|---|---|---|---|
| PERF-01 | Smoke | 1 VU · 1 min | Validar script y endpoints | Cada PR y push (bloqueante) |
| PERF-02 | Load | Rampa a 20 VUs, meseta, descenso (~6 min) | Carga esperada y estabilidad | Push a `main` y programado |
| PERF-03 | Stress | Escalones 10 → 20 → 40 → 60 VUs (~9 min) | Identificar el punto de degradación | Manual |
| PERF-04 | Spike | 5 VUs → pico de 40 VUs → 5 VUs (~4 min) | Reacción y recuperación ante picos | Manual |

**Supuestos de carga:** los valores de VUs son una referencia académica y se ajustan a la capacidad del equipo. k6 y la aplicación comparten la misma máquina, lo que limita los resultados; las especificaciones del equipo de ejecución se declaran en el informe de rendimiento.

**Clasificación de errores en el análisis:**
- **Funcionales:** respuestas de negocio esperables (p. ej. 409).
- **Saturación:** crecimiento de latencia o errores 5xx atribuibles a la aplicación bajo carga.
- **Limitaciones del entorno:** CPU compartida entre k6 y los servicios, límites de sockets del sistema operativo.

---

## 6. Herramientas y justificación

| Herramienta | Uso | Justificación técnica |
|---|---|---|
| **Jest** | Runner de integración y contrato | Estándar en Node.js; permite tres *projects* independientes (integración, consumidor, proveedor) con una única configuración; reporte JUnit para CI |
| **Fetch nativo de Node** | Cliente HTTP en las pruebas | Disponible en Node 20+, sin dependencias adicionales; los servicios se prueban como procesos reales |
| **Pact JS** | Pruebas de contrato | Referencia en contratos dirigidos por el consumidor; genera contratos versionables y verifica al proveedor real con *provider states*; matchers de tipo y formato |
| **Playwright** | Pruebas UI E2E | Espera automática (evita esperas fijas), selectores accesibles, arranque del servidor integrado (`webServer`), trazas y reporte HTML |
| **k6** | Pruebas de rendimiento | Scripts versionables en JavaScript, thresholds que devuelven código de salida distinto de cero (utilizables como Quality Gate), métricas por *tags* |
| **ESLint** | Análisis estático | La aplicación no tiene etapa de compilación; el análisis estático actúa como validación previa a las pruebas |
| **GitHub Actions** | Pipeline CI/CD | Integrado con el repositorio, dependencias entre jobs (`needs`) como Quality Gates, artifacts para evidencias |
| **npm ci + package-lock.json** | Instalación de dependencias | Instalación reproducible y determinista; falla si `package.json` y el lockfile divergen |

---

## 7. Ambientes y configuración

| Ambiente | Uso | Configuración |
|---|---|---|
| **Local (desarrollo)** | Desarrollo y ejecución de todas las suites, incluido stress/spike | Windows 11 · Node.js 24 · `npm run start:test` |
| **CI (GitHub Actions)** | Ejecución automática en PR y en `main` | `ubuntu-latest` · Node.js 22 LTS · Chromium de Playwright · k6 |
| **Demo (opcional)** | Despliegue posterior a los Quality Gates | Solo desde `main` tras superar todos los controles; **sin** `TEST_MODE` |

**Puertos:** Gateway 3000 (configurable con `PORT`), Inventory 4001, Booking 4002.

**Reproducibilidad:** dependencias fijadas en `package-lock.json` e instaladas con `npm ci` tanto en local como en CI. Compatibilidad declarada: Node.js ≥ 20 (`engines` en `package.json`).

---

## 8. Datos de prueba y estrategia de aislamiento

### 8.1 Problema

El estado vive en memoria y es compartido: solo existen dos habitaciones disponibles y cada reserva modifica el estado global. Sin control, las pruebas dependerían del orden de ejecución y el escenario de carga agotaría el inventario en dos iteraciones (riesgo R-08).

### 8.2 Solución: hooks de soporte habilitados con `TEST_MODE`

| Endpoint | Servicio | Función |
|---|---|---|
| `POST /__test/reset` | Inventory | Restablece los datos iniciales y elimina las habitaciones de carga |
| `POST /__test/seed` `{count}` | Inventory | Agrega N habitaciones disponibles (`PERF-00001…`, máx. 10 000) |
| `POST /__test/reset` | Booking | Vacía las reservas y reinicia la secuencia de IDs (`B0001`) |

**Salvaguardas:**
- Implementados en un módulo independiente (`src/test-hooks.js`); la lógica de negocio no se modifica.
- Solo se registran con `TEST_MODE=true` (`npm run start:test`). En ejecución normal responden **404** (verificado).
- El ambiente de demostración se despliega sin `TEST_MODE`.

### 8.3 Conjuntos de datos

| Conjunto | Contenido | Uso |
|---|---|---|
| Base | R101, R102 disponibles; R103 no disponible | Integración, contrato, UI |
| Inexistente | R999 | Casos de "no encontrado" |
| Inválidos | Nombre vacío / solo espacios, `nights` 0, 31, 2.5, "2", `roomId` numérico | Validación (IT-04, UI-04) |
| Malicioso | `customerName` con etiquetas HTML/JS | Seguridad en UI (UI-07) |
| Carga | N habitaciones `PERF-*` generadas en `setup()` | Rendimiento |

**Regla de aislamiento:** cada prueba de integración y UI ejecuta reset antes de comenzar y no depende del resultado de otra prueba. Las suites se ejecutan en serie por compartir puertos y estado.

---

## 9. Criterios de entrada, salida, suspensión y reanudación

### 9.1 Entrada
- El código compila sin errores de análisis estático (`npm run validate`).
- `npm ci` finaliza sin errores.
- Los tres servicios arrancan y sus endpoints de salud responden `UP`.
- Los datos iniciales están cargados (reset ejecutado).

### 9.2 Salida
- 100 % de las pruebas de integración, contrato y UI aprobadas, o fallos documentados como defectos conocidos con su severidad.
- Thresholds del smoke de rendimiento cumplidos.
- Todos los riesgos Crítico y Altos con al menos una prueba ejecutada.
- Ningún defecto de severidad crítica abierto sin análisis y decisión documentada.
- Evidencias publicadas (reportes como artifacts del pipeline).

### 9.3 Suspensión
- Alguno de los servicios no arranca o no supera el health check.
- Más del 30 % de las pruebas de una suite fallan por causas de ambiente (puertos ocupados, dependencias no instaladas).
- Resultados no reproducibles: la misma prueba produce resultados distintos sin cambios de código (inestabilidad).
- El smoke de rendimiento falla por errores funcionales (no tiene sentido ejecutar load/stress).

### 9.4 Reanudación
- Se identificó y corrigió la causa de la suspensión.
- Se reejecutan los criterios de entrada y luego la suite completa afectada, comenzando por el smoke cuando corresponda.

---

## 10. Quality Gates y métricas

### 10.1 Quality Gates del pipeline

| Gate | Condición de aprobación | Evento | Bloquea | Riesgos que protege |
|---|---|---|---|---|
| **QG-1** Validación | `npm ci` y `npm run validate` sin errores | PR, push a `main` | Sí | Base para todos |
| **QG-2** Integración | 100 % de pruebas aprobadas | PR, push a `main` | Sí | R-01, R-03, R-04, R-05, R-09 |
| **QG-3** Contrato | Pacts del consumidor generados y verificación del proveedor 100 % | PR, push a `main` | Sí | R-02 |
| **QG-4** UI | 100 % de escenarios aprobados | PR, push a `main` | Sí | R-01, R-03, R-05, R-06 |
| **QG-5** Smoke de rendimiento | `http_req_failed < 1 %` · `checks > 99 %` · p95 consulta < 800 ms · p95 reserva < 1500 ms | PR, push a `main` | Sí | R-07 |
| **QG-6** Load | Mismos thresholds bajo carga de 20 VUs | Push a `main`, programado | Sí (en `main`) | R-07 |
| **Deploy** | Depende de QG-1…QG-5 | Solo push a `main` | — | — |

La protección de la rama `main` exigirá estos checks como obligatorios, de modo que un PR no pueda integrarse si alguno falla.

### 10.2 Thresholds de rendimiento

| Métrica | Umbral | Fundamento |
|---|---|---|
| `http_req_failed` | < 1 % | Objetivo de laboratorio del enunciado |
| `http_req_duration{flow:query}` p95 | < 800 ms | Objetivo de laboratorio para respuestas GET |
| `http_req_duration{flow:booking}` p95 | < 1500 ms | Objetivo de laboratorio para el flujo de reserva |
| `checks` | > 99 % | Las respuestas deben ser funcionalmente correctas, no solo rápidas |

Estos umbrales son **objetivos de laboratorio**, no SLA productivos. Un incumplimiento no se corrige relajando el umbral: se registra, se reproduce en condiciones controladas y se analiza.

### 10.3 Métricas de calidad

| Métrica | Definición | Objetivo |
|---|---|---|
| Tasa de aprobación por suite | Pruebas aprobadas / ejecutadas | 100 % en suites bloqueantes |
| Cobertura de riesgos | Riesgos con al menos una prueba ejecutada / riesgos identificados | 100 % de Crítico y Altos |
| Defectos por severidad | Conteo de defectos abiertos y cerrados por severidad | 0 críticos sin decisión documentada |
| Tasa de pruebas inestables | Pruebas con resultado distinto en reejecuciones sin cambios | 0 % |
| Duración del pipeline | Tiempo total del workflow en PR | < 15 min |
| Métricas de rendimiento | p95 por flujo, `http_req_failed`, `http_reqs` (throughput), `checks` | Según 10.2 |

---

## 11. Matriz de trazabilidad

| Riesgo | Prioridad | Integración | Contrato | UI | Rendimiento | Gate |
|---|---|---|---|---|---|---|
| R-01 Proveedor lento o caído | Crítica | IT-05, IT-08 | — | UI-06 | PERF-03 | QG-2, QG-4 |
| R-02 Ruptura de contrato | Alta | IT-03 | CT-01…CT-06 | — | — | QG-3 |
| R-03 Doble reserva | Alta | IT-01, IT-02, IT-07 | — | UI-02, UI-03, UI-05 | PERF-02, PERF-03 | QG-2, QG-4 |
| R-04 Estado inconsistente | Alta | IT-06 | — | — | — | QG-2 |
| R-05 Validación inconsistente | Alta | IT-04 | — | UI-04 | — | QG-2, QG-4 |
| R-06 XSS almacenado | Alta | — | — | UI-07 | — | QG-4 |
| R-07 Degradación bajo carga | Media | — | — | — | PERF-01…PERF-04 | QG-5, QG-6 |
| R-08 Pruebas no deterministas | Alta | Reset en todas | Provider states | Reset en todas | Seed en `setup()` | Tasa de inestabilidad |
| R-09 Enrutamiento del gateway | Baja | IT-09 | — | — | — | QG-2 |

---

## 12. Resultados y defectos

> _Esta sección se completa al finalizar la ejecución de las suites._

### 12.1 Resumen de ejecución

| Suite | Total | Aprobadas | Fallidas | Evidencia |
|---|---|---|---|---|
| Integración | | | | |
| Contrato | | | | |
| UI | | | | |
| Rendimiento (smoke/load/stress/spike) | | | | |

### 12.2 Defectos identificados

| ID | Descripción | Severidad | Estado | Detectado por |
|---|---|---|---|---|
| DEF-01 | `GET /api/inventory` (ruta raíz del gateway) responde 404; las subrutas funcionan. El gateway intenta reasignar `req.path`, que es de solo lectura | Baja | Confirmado (prueba manual preliminar) | IT-09 |
| DEF-02 | Booking no aplica timeout a las llamadas a Inventory | _Por confirmar_ | Hipótesis del análisis de código | IT-08 |
| DEF-03 | Posible bloqueo de habitación sin reserva registrada ante respuesta no procesable del proveedor | _Por confirmar_ | Hipótesis del análisis de código | IT-06 |
| DEF-04 | Validación de `customerName` inconsistente entre UI y API | _Por confirmar_ | Hipótesis del análisis de código | IT-04, UI-04 |
| DEF-05 | Posible XSS almacenado en el listado de reservas | _Por confirmar_ | Hipótesis del análisis de código | UI-07 |

El detalle de cada defecto (pasos para reproducir, resultado esperado y obtenido, evidencia) se registra en [`defectos.md`](defectos.md).

---

## 13. Riesgos del proyecto de pruebas

| Riesgo | Mitigación |
|---|---|
| Puertos ocupados en la máquina local | Puerto del gateway configurable (`PORT`); verificación de salud como criterio de entrada |
| Diferencias entre el ambiente local (Windows) y CI (Linux) | Dependencias fijadas con `npm ci`; el pipeline es la fuente de verdad para los Quality Gates |
| Resultados de rendimiento afectados por el hardware local | Declarar especificaciones del equipo; comparar solo ejecuciones en las mismas condiciones |
| Dependencias de desarrollo con vulnerabilidades moderadas reportadas por `npm audit` | Riesgo aceptado: afectan solo a herramientas de prueba (transitivas de Jest), no al código ejecutado en la aplicación; se revisará en cada actualización |
