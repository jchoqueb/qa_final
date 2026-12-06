# Test Strategy – Reserva360

| Campo | Valor |
|---|---|
| Proyecto | Reserva360 – Estrategia integral de aseguramiento de calidad |
| Módulo | QA Automation y Estrategias de Testing Modernas – Proyecto final (Semana 8) |
| Versión del documento | 2.2 – versión final: resultados (§12), nivel unitario selectivo (§5.0) y despliegue continuo verificado |
| Repositorio | https://github.com/jchoqueb/qa_final |
| Equipo | _Juan Choque Baldiviezo_ |

---

## 1. Objetivo

Definir cómo se evaluará la calidad de Reserva360 en los niveles de **integración, contrato, interfaz de usuario y rendimiento** (con un nivel **unitario selectivo** para los riesgos más altos), y cómo esos controles se automatizan en un pipeline CI/CD que **bloquea la entrega** cuando no se cumplen los Quality Gates y **despliega y verifica** automáticamente lo que los supera.

La estrategia está guiada por riesgos: cada prueba existe porque mitiga un riesgo identificado (sección 4), y cada Quality Gate indica qué riesgos protege (sección 10). La trazabilidad completa se encuentra en la sección 11.

---

## 2. Descripción del sistema

### 2.1 Arquitectura

Reserva360 es una aplicación distribuida compuesta por tres procesos Node.js/Express independientes:

| Componente | Responsabilidad | Puerto |
|---|---|---|
| Frontend y Gateway | Sirve la interfaz web y enruta las solicitudes del navegador a los servicios | 3000 |
| Inventory API | Habitaciones, disponibilidad y bloqueo de una habitación | 4001 |
| Booking API | Valida y registra reservas; consume Inventory API | 4002 |

```mermaid
flowchart LR
    U[Navegador] -->|HTTP :3000| G[Gateway y Frontend]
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
| Unitario (selectivo) | Cliente HTTP de Booking hacia Inventory: petición correcta (método, ruta, codificación), manejo de errores del proveedor, fallos de red, cuerpos no JSON y ausencia de timeout. Solo riesgos Críticos y Altos |
| Integración Booking ↔ Inventory | Reserva exitosa, no disponible, inexistente, validación, fallos y latencia del proveedor, concurrencia y consistencia de estado |
| Contrato consumidor/proveedor | Método, ruta, parámetros, códigos HTTP, estructura y tipos de request/response, campos obligatorios y estructura de error |
| Interfaz de usuario | Carga de habitaciones, restricciones de selección, reserva completa, validaciones, actualización del estado tras reservar, comportamiento ante servicio no disponible |
| Rendimiento | Tiempos de respuesta, tasa de errores y throughput de consulta y reserva en escenarios smoke, load, stress y spike, más un breakpoint exploratorio |
| Pipeline CI/CD | Ejecución automática de todas las suites, Quality Gates bloqueantes, publicación de evidencias, protección de la rama `main` y despliegue continuo con smoke posterior |
| Análisis estático | Reglas ESLint sobre servicios, frontend, pruebas y scripts k6 |

### 3.2 Fuera del alcance

| Elemento | Justificación |
|---|---|
| Autenticación y autorización | La aplicación no implementa usuarios ni permisos |
| Persistencia y recuperación de datos | El almacenamiento es en memoria por diseño didáctico |
| Pruebas unitarias de riesgos Medios y Bajos y de los handlers | La validación (R-05, Media) y el enrutamiento (R-08, Baja) se cubren desde la API; los handlers combinan validación y llamadas HTTP, por lo que su valor está en la integración. Las unitarias se reservan para la lógica aislable de riesgos Críticos y Altos (§5.0) |
| Compatibilidad multi-navegador completa | Se usa Chromium como navegador de referencia; el riesgo de incompatibilidad es bajo (HTML/JS estándar sin frameworks) |
| Pentesting / auditoría de seguridad formal | Fuera del objetivo del módulo. Los hallazgos de seguridad evidentes (p. ej. XSS) sí se documentan como defectos |
| Capacidad productiva real | Las pruebas de carga se ejecutan en un entorno de laboratorio; sus resultados no constituyen una garantía de capacidad productiva |
| Accesibilidad (WCAG) completa | Fuera de alcance; se aprovechan roles y etiquetas accesibles como selectores, lo que aporta una verificación indirecta |

---

## 4. Análisis de riesgos

Esta sección analiza **riesgos del producto** (Reserva360). Los riesgos del propio proyecto de pruebas se tratan por separado en la sección 13, siguiendo la distinción entre riesgo de producto y riesgo de proyecto.

### 4.1 Método y escala

Se utiliza un análisis inspirado en FMEA: **RPN (Risk Priority Number) = Probabilidad × Impacto × Detectabilidad**, cada factor puntuado de 1 a 3.

| Valor | Probabilidad (P) | Impacto (I) | Detectabilidad (D) |
|---|---|---|---|
| **3** | El defecto es visible en el código y se manifiesta con **uso normal** | **Severo:** pérdida o corrupción de reservas, servicio caído o vulnerabilidad de seguridad | **Difícil:** sin pruebas automatizadas se descubriría en producción o pasaría inadvertido |
| **2** | El código lo permite, pero requiere una **condición específica** (concurrencia, fallo de red, cambio futuro, entrada maliciosa) | **Moderado:** funcionalidad degradada o confusa, sin pérdida de datos | **Media:** se detecta con cierto esfuerzo o bajo condiciones particulares |
| **1** | Existen mecanismos que lo previenen; solo ocurriría en casos excepcionales | **Menor:** molestia o defecto estético con alternativa sencilla | **Fácil:** cualquier persona lo nota al usar la aplicación |

**Rangos de prioridad (RPN 1–27):** 18–27 **Crítica** · 12–17 **Alta** · 6–11 **Media** · 1–5 **Baja**.

**Regla de desempate:** a igual RPN se prioriza el mayor impacto y, luego, la mayor probabilidad.

**¿Por qué incluir detectabilidad?** Con P × I varios riesgos quedaban empatados. La detectabilidad discrimina los riesgos que **solo una prueba automatizada puede revelar** a tiempo (p. ej. una ruptura de contrato o un XSS) de los que cualquier usuario notaría de inmediato, y justifica directamente la inversión en automatización.

### 4.2 Evaluación de riesgos (ordenados por RPN)

| ID | Riesgo | Tipo | Evidencia en el código | P | I | D | RPN | Prioridad |
|---|---|---|---|---|---|---|---|---|
| R-01 | **Inventory lento o caído bloquea o rompe la creación de reservas** | Técnico (resiliencia) | Booking invoca Inventory con `fetch` **sin timeout**; un proveedor lento deja la solicitud colgada indefinidamente | 3 | 3 | 3 | **27** | **Crítica** |
| R-02 | **Ruptura de contrato entre Booking e Inventory** | Técnico (integración) | Booking depende de `available` (boolean) y reenvía el cuerpo de error de Inventory sin transformarlo | 2 | 3 | 3 | **18** | **Crítica** |
| R-06 | **XSS almacenado** en el listado de reservas | Seguridad | `public/app.js` inserta `customerName` con `innerHTML` sin escapar | 2 | 3 | 3 | **18** | **Crítica** |
| R-04 | **Estado inconsistente entre servicios**: habitación bloqueada en Inventory sin reserva en Booking | Funcional (integridad de datos) | Si la comunicación falla después de que `/reserve` bloqueó la habitación, Booking responde 503 y no revierte el bloqueo | 2 | 3 | 2 | **12** | Alta |
| R-09 | **Falta de observabilidad** para diagnosticar degradaciones | Técnico / Rendimiento | Los servicios no emiten logs estructurados ni métricas; no es posible atribuir la latencia a un salto concreto | 3 | 2 | 2 | **12** | Alta |
| R-07 | **Degradación del rendimiento bajo carga** | Rendimiento | Cada reserva implica dos llamadas HTTP encadenadas más el salto del gateway | 2 | 2 | 3 | **12** | Alta |
| R-03 | **Doble reserva de una misma habitación** por solicitudes concurrentes | Funcional | Booking consulta y luego reserva en dos llamadas (ventana *check-then-act*), pero Inventory revalida de forma atómica en `/reserve` | 1 | 3 | 3 | **9** | Media |
| R-05 | **Validaciones inconsistentes entre UI y API** | Funcional | La UI exige `minlength=2`; la API acepta 1 carácter. Un nombre de solo espacios supera la validación HTML pero la API lo rechaza | 3 | 2 | 1 | **6** | Media |
| R-08 | **Enrutamiento incorrecto del gateway** | Técnico | El gateway intenta reasignar `req.path`, propiedad de solo lectura en Express | 2 | 1 | 2 | **4** | Baja |

**Cobertura por tipo:** funcional (R-03, R-04, R-05) · técnico (R-01, R-02, R-08, R-09) · rendimiento (R-07, R-09) · seguridad (R-06).

### 4.3 Justificación de la puntuación

| ID | P | I | D |
|---|---|---|---|
| R-01 | 3: no requiere un error; basta la latencia normal de un sistema distribuido | 3: no se puede reservar y las solicitudes colgadas consumen recursos de Booking | 3: en local Inventory responde rápido; el problema solo aparece ante un proveedor lento |
| R-02 | 2: depende de un cambio futuro en Inventory | 3: si cambia `available`, `!availability.available` es siempre verdadero y **se rechazan todas las reservas** | 3: cada servicio funciona aislado; la incompatibilidad aparece al integrarse en producción |
| R-06 | 2: requiere una entrada maliciosa (el formulario es anónimo, lo que acerca P a 3) | 3: el código inyectado se ejecuta en el navegador de todos los que ven el listado | 3: invisible con uso normal |
| R-04 | 2: requiere un fallo de comunicación posterior al bloqueo; poco frecuente, pero propio de sistemas distribuidos | 3: la habitación queda bloqueada sin reserva asociada; nadie puede reservarla | 2: es visible ("No disponible" sin reserva en el listado), pero solo para quien compare ambos datos |
| R-09 | 3: la ausencia es un hecho, no una posibilidad | 2: no afecta a los datos, pero impide diagnosticar y prolonga los incidentes | 2: la carencia se descubre durante el primer incidente de rendimiento |
| R-07 | 2: Node.js gestiona bien la concurrencia de E/S; la degradación es posible, no segura | 2: los datos siguen siendo correctos; el sistema se vuelve lento | 3: las pruebas funcionales no lo revelan; solo aparece bajo carga |
| R-03 | 1: la revalidación atómica de Inventory (sin `await` entre la comprobación y el bloqueo) previene la doble reserva | 3: dos clientes con la misma habitación confirmada | 3: la concurrencia no se reproduce manualmente |
| R-05 | 3: se reproduce siempre con un nombre de una letra o de solo espacios | 2: experiencia confusa, sin pérdida de datos | 1: cualquier usuario lo nota en el formulario |
| R-08 | 2: el defecto existe, pero afecta a una ruta que la UI no utiliza | 1: las rutas reales funcionan | 2: solo se descubre al invocar la ruta raíz |

**Revisión de R-03:** el análisis inicial asignó P = 2 por la ventana *check-then-act* de Booking. Al revisar Inventory se verificó que `/reserve` revalida y bloquea en una única operación síncrona, por lo que la probabilidad se redujo a 1. IT-07 se mantiene como **prueba de regresión**: si el bloqueo pasara a ser asíncrono (p. ej. con una base de datos), la protección podría perderse.

**Sensibilidad del análisis:** la puntuación es juicio experto respaldado por evidencia en el código. El caso más sensible es R-06: con P = 3 su RPN sería 27; la prioridad (Crítica) no cambia.

### 4.4 Mitigación y riesgo residual

Las pruebas **detectan** los riesgos; no los eliminan. El riesgo residual indica la exposición que permanece tras aplicar la mitigación propuesta en este proyecto.

| ID | Prioridad inicial | Pruebas que lo mitigan | Gate | Riesgo residual | Recomendación para reducirlo |
|---|---|---|---|---|---|
| R-01 | Crítica | UT-05, UT-06, IT-05, IT-08, IT-09, UI-06, PERF-03 | QG-1, QG-2, QG-4 | **Crítica** mientras no se corrija el código | Timeout en las llamadas a Inventory (`AbortSignal.timeout`) y circuit breaker |
| R-02 | Crítica | UT-01…UT-04, CT-01…CT-06 | QG-1, QG-3 | **Baja**: el gate impide integrar un cambio incompatible | Publicar contratos en un Pact Broker y usar `can-i-deploy` antes del despliegue |
| R-06 | Crítica | UI-07 | QG-4 | **Alta** mientras no se corrija el código | Renderizar datos de usuario con `textContent` o escapado; política CSP |
| R-04 | Alta | UT-07, IT-06 | QG-1, QG-2 | **Alta** mientras no se corrija el código | Compensación (liberar la habitación si falla el registro) u operación idempotente |
| R-09 | Alta | Medición por salto en k6 (gateway frente a servicios directos) en PERF-02 y PERF-03 | N/A | **Media**: la medición externa permite aislar el salto lento | Logs estructurados con `requestId` y endpoint de métricas por servicio |
| R-07 | Alta | PERF-01…PERF-05 | QG-5, QG-6 | **Media**: los thresholds detectan regresiones de rendimiento antes de integrar | Reutilizar conexiones (keep-alive) y reducir saltos HTTP en el flujo de reserva |
| R-03 | Media | IT-01, IT-02, IT-07, IT-10, UI-02, UI-03, UI-05 | QG-2, QG-4 | **Baja**: prevenido por diseño y protegido por regresión | Mantener la operación de bloqueo atómica ante cambios de persistencia |
| R-05 | Media | IT-04, UI-04 | QG-2, QG-4 | **Media** mientras no se unifiquen las reglas | Aplicar la misma regla en UI y API (longitud mínima y `trim`) |
| R-08 | Baja | IT-09 | QG-2 | **Baja** | Reescribir la ruta mediante `req.url` en lugar de `req.path` |

### 4.5 Mapa de calor (Probabilidad × Impacto)

| | Impacto 1 | Impacto 2 | Impacto 3 |
|---|---|---|---|
| **P = 3** | | R-05, R-09 | **R-01** |
| **P = 2** | R-08 | R-07 | **R-02**, **R-06**, R-04 |
| **P = 1** | | | R-03 |

La detectabilidad no se representa en el mapa; es el factor que eleva R-02, R-06 y R-07 respecto de riesgos con igual P × I.

La prioridad determina el orden de implementación y la profundidad de las pruebas: los riesgos Críticos y Altos tienen cobertura en al menos un nivel del pipeline, y los Críticos en un gate bloqueante.

---

## 5. Enfoque por nivel de prueba

La distribución sigue el principio de la pirámide de pruebas: más verificaciones en los niveles rápidos y estables (unitario, integración, contrato) y menos, pero representativas, en los niveles costosos (UI, rendimiento). Como la aplicación tiene poca lógica aislable, la base es la integración (distribución tipo *honeycomb*, habitual en microservicios) y el nivel unitario se aplica de forma **selectiva**. Cada nivel tiene una responsabilidad explícita para **evitar duplicación**.

**Terminología:** una **prueba** es un escenario identificado (UT-xx, IT-xx, CT-xx, UI-xx) que verifica un comportamiento ligado a un riesgo; un **caso** es cada ejecución concreta de esa prueba (por ejemplo, cada fila de una tabla de datos inválidos o cada valor límite). En total hay **30 pruebas** (7 unitarias, 10 de integración, 6 de contrato y 7 de UI) con **69 casos**. Los reportes JUnit y la tabla del Quality Gate cuentan casos.

```mermaid
flowchart TB
    P["Rendimiento (k6) · 4 escenarios y breakpoint<br/>¿Responde dentro de objetivo bajo carga?"]
    U["UI (Playwright) · 7 pruebas / 12 casos<br/>¿El usuario completa los flujos críticos?"]
    C["Contrato (Pact) · 6 interacciones<br/>¿Las interfaces entre servicios son compatibles?"]
    I["Integración (Jest) · 10 pruebas / 40 casos<br/>¿Booking e Inventory colaboran correctamente?"]
    T["Unitario (Jest) · 7 pruebas / 10 casos<br/>¿El cliente HTTP maneja bien cada respuesta del proveedor?"]
    S["Análisis estático (ESLint)"]
    P --- U --- C --- I --- T --- S
```

### 5.0 Unitario (selectivo: solo riesgos Críticos y Altos)

**Criterio de selección:** una prueba unitaria se justifica solo donde hay **lógica aislable** que mitiga un riesgo **Crítico o Alto**. La única pieza que cumple ambas condiciones es el cliente HTTP de Booking hacia Inventory (`src/inventory-client.js`): concentra R-01, R-02 y R-04. Probarlo aislado permite verificar casos que en integración requieren un stub y dos procesos, y señala la **causa exacta** de DEF-02 y DEF-03.

**Qué no se prueba aquí:** la colaboración real entre servicios (integración) ni la compatibilidad con el proveedor real (contrato).

**Enfoque técnico:** `fetch` se reemplaza por un doble de prueba (`jest.spyOn`), sin puertos ni procesos; la suite completa tarda menos de 1 s y se ejecuta en QG-1, antes que cualquier otra prueba. Las pruebas se validaron con **6 mutaciones** del cliente (método, ruta, codificación, manejo de errores, JSON inválido y corrección de DEF-02): todas detectadas.

| ID | Escenario | Resultado esperado | Riesgo |
|---|---|---|---|
| UT-01 | `getAvailability` | `GET /rooms/:id/availability`; devuelve `{ok, status, body}` sin alterar el cuerpo | R-02 |
| UT-02 | `reserveRoom` | `POST /rooms/:id/reserve` | R-02 |
| UT-03 | Identificadores con caracteres de ruta (`../rooms`, `?`, espacios), 3 casos | Se codifican: no pueden alterar la ruta del proveedor | R-02 |
| UT-04 | Respuestas 404 y 409 del proveedor, 2 casos | No lanzan error; se conserva el cuerpo de error que Booking reenvía | R-02 |
| UT-05 | Fallo de red | La promesa se rechaza (Booking responde 503) | R-01 |
| UT-06 | Límite de tiempo en cada llamada (DEF-02, `test.failing`) | Cada llamada a `fetch` define un `AbortSignal`; hoy no lo hace | R-01 |
| UT-07 | Cuerpo que no es JSON con estado 200 | La promesa se rechaza: es la causa de DEF-03 (la habitación ya bloqueada no se libera) | R-04 |

### 5.1 Integración

**Qué se prueba:** el comportamiento conjunto de Booking API e Inventory API, incluidos los efectos secundarios sobre el estado de ambos servicios.

**Qué no se prueba aquí:** la presentación en pantalla (UI) ni la forma exacta del contrato (contrato).

**Enfoque técnico:**
- Los servicios se levantan como procesos reales con `TEST_MODE=true`.
- Para los casos de fallo y de "no invocación" se reemplaza Inventory por un **stub HTTP controlado por la prueba** (vía la variable `INVENTORY_URL`), que registra las llamadas recibidas y simula errores o latencia.
- Las aserciones verifican **efectos**, no solo códigos HTTP: tras cada operación se consulta el estado de Inventory y el listado de Booking.

| ID | Escenario | Resultado esperado | Riesgo |
|---|---|---|---|
| IT-01 | Reserva exitosa de habitación disponible | 201, `status: CONFIRMED`, nombre recortado; la habitación pasa a `available:false`; la reserva aparece en `GET /bookings`; un segundo intento sobre la misma habitación recibe 409 | R-03 |
| IT-02 | Habitación no disponible (R103) | 409 `ROOM_UNAVAILABLE`; no se crea reserva; inventario sin cambios | R-03 |
| IT-03 | Habitación inexistente (R999) y `roomId` con caracteres de ruta | 404 `ROOM_NOT_FOUND` propagado de forma controlada; no se crea reserva | R-02 |
| IT-04 | Datos inválidos (14 casos en tabla) y valores límite `nights` = 1 y 30 | Inválidos: 400 `VALIDATION_ERROR` y **el stub de Inventory no recibe ninguna llamada**. Límites: 201. Incluye DEF-04 | R-05 |
| IT-05 | Inventory no disponible (conexión rechazada) | 503 `INVENTORY_SERVICE_UNAVAILABLE`; no se crea reserva; Booking sigue operativo | R-01 |
| IT-06 | Inventory responde a `/reserve` con un cuerpo no procesable | 503 controlado y sin reserva registrada; con un stub con estado se verifica que la habitación no quede bloqueada (DEF-03) | R-04 |
| IT-07 | 5 solicitudes concurrentes sobre la misma habitación; 2 concurrentes sobre habitaciones distintas | Exactamente una 201 y cuatro 409; una sola reserva; IDs únicos en reservas simultáneas | R-03 |
| IT-08 | Inventory responde con 6 s de latencia | Booking debería responder 503 en menos de 3 s (DEF-02) | R-01 |
| IT-09 | Rutas del gateway hacia ambos servicios y gateway con Booking caído | Las rutas responden con el código y cuerpo del servicio destino; 503 `UPSTREAM_UNAVAILABLE` si un servicio no responde, sin afectar al otro. Incluye DEF-01 | R-08, R-01 |
| IT-10 | Conflicto tardío: disponibilidad positiva pero `/reserve` responde 409; disponibilidad negativa | Se propaga 409 sin crear reserva; Booking consulta antes de reservar y no reserva si la habitación no está disponible | R-03 |

### 5.2 Contrato

**Qué se prueba:** que las expectativas de Booking (consumidor) sobre Inventory (proveedor) estén documentadas en un contrato ejecutable y que el proveedor real las cumpla.

**Qué no se prueba aquí:** la lógica de negocio ni el flujo completo; solo la compatibilidad de la interfaz.

**Herramienta:** Pact (contratos dirigidos por el consumidor).
- **Consumidor:** se ejercita el cliente HTTP real de Booking (`src/inventory-client.js`) contra el mock server de Pact; si el cliente no realiza exactamente la solicitud declarada, la prueba falla. Las 6 interacciones generan el contrato `pacts/BookingAPI-InventoryAPI.json` (Pact Specification v3).
- **Refactorización de testabilidad:** las llamadas a Inventory estaban embebidas en el handler `POST /bookings`. Se extrajeron a `src/inventory-client.js` sin cambiar el comportamiento; la equivalencia se verificó con la suite de integración completa (los 40 casos aprobados antes y después, incluidos los 4 defectos conocidos).
- **Proveedor:** el pact se verifica contra Inventory real. Los *provider states* se preparan con el hook `POST /__test/reset`.
- Se usan **matchers de tipo y formato** (`string` para identificadores y mensajes; `regex` para fechas ISO-8601 y `Content-Type`), de modo que el contrato valida estructura y tipos sin acoplarse a valores concretos. Los valores de los que depende la lógica del consumidor (`available`, `reserved`, `status`, códigos de error y de estado HTTP) se fijan con valores exactos.

| ID | Provider state | Request | Response esperada |
|---|---|---|---|
| CT-01 | R101 disponible | `GET /rooms/R101/availability` | 200 `{roomId: string, available: true, checkedAt: ISO-8601}` |
| CT-02 | R103 no disponible | `GET /rooms/R103/availability` | 200 `{roomId, available: false, checkedAt}` |
| CT-03 | R999 no existe | `GET /rooms/R999/availability` | 404 `{error:{code:"ROOM_NOT_FOUND", message: string}}` |
| CT-04 | R101 disponible | `POST /rooms/R101/reserve` | 200 `{roomId, reserved: true, status: "HELD"}` |
| CT-05 | R103 no disponible | `POST /rooms/R103/reserve` | 409 `{error:{code:"ROOM_UNAVAILABLE", message}}` |
| CT-06 | R999 no existe | `POST /rooms/R999/reserve` | 404 `{error:{code, message}}` – estructura de error estable |

**Validación del gate (ejecutada localmente):** se introdujeron cambios incompatibles, uno a la vez, y todos fueron detectados:

| Cambio introducido | Lado | Resultado |
|---|---|---|
| Renombrar `available` → `isAvailable` | Proveedor | Verificación fallida (CT-01, CT-02) |
| `checkedAt` como número en lugar de fecha ISO-8601 | Proveedor | Verificación fallida: `$.checkedAt` no cumple el formato |
| Responder 400 en lugar de 409 al reservar no disponible | Proveedor | Verificación fallida (CT-05) |
| Cliente invoca la reserva con `PUT` en lugar de `POST` | Consumidor | CT-04, CT-05 y CT-06 fallidos |

La demostración se repitió en el pipeline con el PR #3, que renombra `available` (§12.3).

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
| UI-04 | Validación de datos inválidos o incompletos (4 casos) | Nombre vacío, sin habitación y noches = 31 bloqueados por el formulario sin enviar la solicitud; un nombre de solo espacios supera el formulario y se muestra el mensaje de validación de la API | R-05 |
| UI-05 | Estado tras reservar (2 casos) | La habitación desaparece de las opciones, su tarjeta cambia a "No disponible" y la reserva aparece en el listado; el estado persiste al recargar | R-03 |
| UI-06 | Servicio no disponible (2 casos, simulado con `page.route`) | Al cargar: "Servicio no disponible" y el mensaje del gateway. Al reservar: se informa el error, no se registra la reserva y la habitación sigue seleccionable | R-01 |
| UI-07 | Nombre con contenido HTML/JS | El nombre se muestra como texto y no se ejecuta código. Documenta DEF-05 con `test.fail` | R-06 |

### 5.4 Rendimiento

**Qué se prueba:** tiempos de respuesta, errores y throughput de los flujos de **consulta** (`GET /api/inventory/rooms`) y **reserva** (`POST /api/bookings/bookings`) a través del gateway, medidos por separado mediante *tags*.

**Herramienta:** k6. Los datos se preparan en `setup()` con `POST /__test/seed`, de modo que cada iteración reserva una habitación distinta y se mide el flujo real de creación (no respuestas 409 por agotamiento).

| ID | Escenario | Perfil de carga | Propósito | Ejecución |
|---|---|---|---|---|
| PERF-01 | Smoke | 1 VU · 1 min | Validar script y endpoints | Cada PR y push (bloqueante) |
| PERF-02 | Load | Rampa a 20 VUs, meseta, descenso (~6 min) | Carga esperada y estabilidad | Push a `main` y programado |
| PERF-03 | Stress | Escalones 10 → 20 → 40 → 60 VUs (~9 min) | Identificar el punto de degradación | Manual |
| PERF-04 | Spike | 5 VUs → pico de 40 VUs → 5 VUs (~3,5 min) | Reacción y recuperación ante picos | Manual |
| PERF-05 | Breakpoint (exploratorio) | Tasa de llegada 10 → 300 iteraciones/s sin think time (6 min), corte automático al incumplir objetivos | Encontrar el límite real cuando el stress por VUs no degrada el sistema | Manual |

**Medición por salto (mitiga R-09):** en load y stress, además del flujo a través del gateway, se miden con *tags* las mismas operaciones directamente contra Booking (:4002) e Inventory (:4001). La diferencia de latencias permite atribuir una degradación al gateway, a Booking o a Inventory sin depender de instrumentación interna de los servicios.

**Resultados:** ver el [informe de rendimiento](informe-k6.md). Los cuatro escenarios obligatorios cumplen los thresholds; el cuello de botella identificado es el gateway (saturación de CPU desde ≈ 200–250 req/s en PERF-05).

**Supuestos de carga:** los valores de VUs son una referencia académica y se ajustan a la capacidad del equipo. k6 y la aplicación comparten la misma máquina, lo que limita los resultados; las especificaciones del equipo de ejecución se declaran en el informe de rendimiento.

**Clasificación de errores en el análisis:**
- **Funcionales:** respuestas de negocio esperables (p. ej. 409).
- **Saturación:** crecimiento de latencia o errores 5xx atribuibles a la aplicación bajo carga.
- **Limitaciones del entorno:** CPU compartida entre k6 y los servicios, límites de sockets del sistema operativo.

---

## 6. Herramientas y justificación

| Herramienta | Uso | Justificación técnica |
|---|---|---|
| **Jest** | Runner de pruebas unitarias, de integración y de contrato | Estándar en Node.js; permite cuatro *projects* independientes (unitario, integración, consumidor, proveedor) con una única configuración; dobles de prueba nativos (`jest.spyOn`); reporte JUnit para CI |
| **Fetch nativo de Node** | Cliente HTTP en las pruebas | Disponible en Node 20 o superior, sin dependencias adicionales; los servicios se prueban como procesos reales |
| **Pact JS** | Pruebas de contrato | Referencia en contratos dirigidos por el consumidor; genera contratos versionables y verifica al proveedor real con *provider states*; matchers de tipo y formato |
| **Playwright** | Pruebas UI E2E | Espera automática (evita esperas fijas), selectores accesibles, arranque del servidor integrado (`webServer`), trazas y reporte HTML |
| **k6** | Pruebas de rendimiento | Scripts versionables en JavaScript, thresholds que devuelven código de salida distinto de cero (utilizables como Quality Gate), métricas por *tags* |
| **ESLint** | Análisis estático | La aplicación no tiene etapa de compilación; el análisis estático actúa como validación previa a las pruebas |
| **GitHub Actions** | Pipeline CI/CD | Integrado con el repositorio, dependencias entre jobs (`needs`) como Quality Gates, artifacts para evidencias |
| **npm ci y package-lock.json** | Instalación de dependencias | Instalación reproducible y determinista; falla si `package.json` y el lockfile divergen |

---

## 7. Ambientes y configuración

| Ambiente | Uso | Configuración |
|---|---|---|
| **Local (desarrollo)** | Desarrollo y ejecución de todas las suites, incluido stress/spike | Windows 11 · Node.js 24 · `npm run start:test` |
| **CI (GitHub Actions)** | Ejecución automática en PR y en `main` | `ubuntu-latest` · Node.js 22 LTS · Chromium de Playwright · k6 |
| **Demo (Render)** | Despliegue continuo posterior a los Quality Gates · [qa-final.onrender.com](https://qa-final.onrender.com/) | Solo desde `main` tras superar todos los controles; **sin** `TEST_MODE`; plan gratuito (se suspende por inactividad) |

**Puertos:** Gateway 3000 (configurable con `PORT`), Inventory 4001, Booking 4002.

**Reproducibilidad:** dependencias fijadas en `package-lock.json` e instaladas con `npm ci` tanto en local como en CI. Compatibilidad declarada: Node.js ≥ 20 (`engines` en `package.json`).

---

## 8. Datos de prueba y estrategia de aislamiento

### 8.1 Problema

El estado vive en memoria y es compartido: solo existen dos habitaciones disponibles y cada reserva modifica el estado global. Sin control, las pruebas dependerían del orden de ejecución y el escenario de carga agotaría el inventario en dos iteraciones (riesgo de proyecto RP-01, sección 13).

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
- 100 % de las pruebas unitarias, de integración, contrato y UI aprobadas, o fallos documentados como defectos conocidos con su severidad.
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
| **QG-1** Validación | `npm ci` y `npm run validate` sin errores; 100 % de pruebas unitarias aprobadas | PR, push a `main` | Sí | Base para todos; R-01, R-02, R-04 (unitarias) |
| **QG-2** Integración | 100 % de pruebas aprobadas | PR, push a `main` | Sí | R-01, R-03, R-04, R-05, R-08 |
| **QG-3** Contrato | Pacts del consumidor generados y verificación del proveedor 100 % | PR, push a `main` | Sí | R-02 |
| **QG-4** UI | 100 % de escenarios aprobados | PR, push a `main` | Sí | R-01, R-03, R-05, R-06 |
| **QG-5** Smoke de rendimiento | `http_req_failed < 1 %` · `checks > 99 %` · p95 consulta < 800 ms · p95 reserva < 1500 ms | PR, push a `main` | Sí | R-07 |
| **QG-6** Load | Mismos thresholds bajo carga de 20 VUs | Push a `main`, programado | No: alerta posterior a la integración (falla el workflow de rendimiento) | R-07, R-09 |
| **Deploy y smoke posterior** | Quality Gate aprobado; después, la URL pública ejecuta el commit aprobado y responden interfaz, gateway, Inventory y Booking, sin hooks de prueba | Solo push a `main` | Falla el workflow si el ambiente no queda operativo | Configuración del ambiente desplegado |

**Implementación:** QG-1 a QG-5 y el deploy están en [`.github/workflows/ci.yml`](../.github/workflows/ci.yml); QG-6 y los escenarios bajo demanda (stress, spike, breakpoint) en [`.github/workflows/performance.yml`](../.github/workflows/performance.yml).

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

El job **Quality Gate** consolida el resultado de todos los controles y publica una tabla resumen en cada ejecución. La protección de la rama `main` lo exige como check obligatorio, de modo que un PR no puede integrarse si cualquier control falla. Integración y contrato se ejecutan en paralelo; UI espera a ambos y el smoke de rendimiento se ejecuta al final, porque medir el rendimiento de un sistema funcionalmente roto no aporta información.

En `main`, tras el Quality Gate, el job de **deploy** ordena el despliegue a Render (Auto-Deploy desactivado: solo el pipeline puede desplegar) y ejecuta un smoke contra la URL pública. Ese smoke espera a que `GET /api/version` informe el commit aprobado, para no verificar por error la versión anterior. El propio job valida su configuración: un secreto faltante o un deploy hook guardado en una variable pública hacen fallar el workflow en lugar de reportar un deploy exitoso.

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

Riesgos ordenados por RPN. El estado de cada prueba y el resultado se incorporan en la sección 12.

| Riesgo | RPN · Prioridad | Unitario | Integración | Contrato | UI | Rendimiento | Gate | Residual |
|---|---|---|---|---|---|---|---|---|
| R-01 Proveedor lento o caído | 27 · Crítica | UT-05, UT-06 | IT-05, IT-08, IT-09 | N/A | UI-06 | PERF-03 | QG-1, QG-2, QG-4 | Crítica |
| R-02 Ruptura de contrato | 18 · Crítica | UT-01…UT-04 | IT-03 | CT-01…CT-06 | N/A | N/A | QG-1, QG-3 | Baja |
| R-06 XSS almacenado | 18 · Crítica | N/A (se manifiesta en el DOM: nivel UI) | N/A | N/A | UI-07 | N/A | QG-4 | Alta |
| R-04 Estado inconsistente | 12 · Alta | UT-07 | IT-06 | N/A | N/A | N/A | QG-1, QG-2 | Alta |
| R-09 Falta de observabilidad | 12 · Alta | N/A | N/A | N/A | N/A | PERF-02, PERF-03 (medición por salto) | QG-6 | Media |
| R-07 Degradación bajo carga | 12 · Alta | N/A | N/A | N/A | N/A | PERF-01…PERF-05 | QG-5, QG-6 | Media |
| R-03 Doble reserva | 9 · Media | N/A | IT-01, IT-02, IT-07, IT-10 | N/A | UI-02, UI-03, UI-05 | PERF-02, PERF-03 | QG-2, QG-4 | Baja |
| R-05 Validación inconsistente | 6 · Media | N/A | IT-04 | N/A | UI-04 | N/A | QG-2, QG-4 | Media |
| R-08 Enrutamiento del gateway | 4 · Baja | N/A | IT-09 | N/A | N/A | N/A | QG-2 | Baja |
| RP-01 Pruebas no deterministas _(proyecto)_ | Alta | Sin estado (doble de `fetch`) | Reset en todas | Provider states | Reset en todas | Seed en `setup()` | Tasa de inestabilidad | Baja |

---

## 12. Resultados y defectos

Resultados de la ejecución final, en local y en el pipeline de GitHub Actions: suites y rendimiento el 2026-12-05; nivel unitario y despliegue continuo el 2026-12-06.

### 12.1 Resumen de ejecución

| Suite | Pruebas | Casos | Aprobados | Fallidos | Evidencia |
|---|---|---|---|---|---|
| Unitario | 7 (UT-01…UT-07) | 10 | 10 (incluye 1 defecto conocido con `test.failing`) | 0 | `artifacts/junit/unit-results.xml` |
| Integración | 10 (IT-01…IT-10) | 40 | 40 (incluye 4 defectos conocidos con `test.failing`) | 0 | `artifacts/junit/integration-results.xml` |
| Contrato | 6 (CT-01…CT-06) | 6 interacciones y la verificación del proveedor | 6 + 1 | 0 | `artifacts/junit/contract-*-results.xml`, `pacts/BookingAPI-InventoryAPI.json` |
| UI | 7 (UI-01…UI-07) | 12 | 12 (incluye 1 defecto conocido con `test.fail`) | 0 | `artifacts/junit/ui-results.xml`, `playwright-report/` |
| Rendimiento (smoke, load, stress, spike y breakpoint) | 5 escenarios (PERF-01…PERF-05) | N/A | 5 (todos los thresholds cumplidos; 0 % errores en > 130 000 solicitudes) | 0 | [`informe-k6.md`](informe-k6.md), `performance/results/` |

### 12.2 Defectos identificados

| ID | Descripción | Severidad | Estado | Detectado por |
|---|---|---|---|---|
| DEF-01 | `GET /api/inventory` (ruta raíz del gateway) responde 404; las subrutas funcionan. El gateway intenta reasignar `req.path`, que es de solo lectura | Baja | Confirmado | IT-09 |
| DEF-02 | Booking no aplica timeout a las llamadas a Inventory | Alta | Confirmado | IT-08, UT-06 |
| DEF-03 | Habitación bloqueada sin reserva registrada ante un fallo posterior al bloqueo | Alta | Confirmado | IT-06 (causa aislada en UT-07) |
| DEF-04 | Validación de `customerName` inconsistente entre UI y API | Media | Confirmado | IT-04, UI-04 |
| DEF-05 | XSS almacenado en el listado de reservas: el código inyectado se ejecuta | Crítica | Confirmado | UI-07 |

El detalle de cada defecto (pasos para reproducir, resultado esperado y obtenido, evidencia) se registra en [`defectos.md`](defectos.md).

**Los cinco defectos estaban anticipados como hipótesis** en el análisis de riesgos inicial (R-01, R-04, R-05, R-06 y R-08) y fueron confirmados por pruebas automatizadas. Permanecen abiertos de forma deliberada: el objetivo del proyecto es evaluar la calidad, no desarrollar la aplicación. Cada uno queda protegido por una prueba `test.failing` / `test.fail` que avisará cuando se corrija.

### 12.3 Validación de los Quality Gates en el pipeline

Se verificó que cada gate bloquea efectivamente la entrega mediante pull requests de demostración con defectos intencionales, cerrados sin integrar:

| Ejecución | Cambio introducido | Resultado del pipeline | Gate que bloqueó |
|---|---|---|---|
| Push a `main` | N/A | ✅ 8/8 jobs aprobados, 7 artifacts publicados | N/A |
| Push a `main` (PR #9) | Deploy continuo a Render | ✅ 8/8 jobs; QG-1 con las pruebas unitarias (10 casos); deploy verificado: la URL pública ejecuta el commit aprobado (`d168b0f`) | N/A |
| [PR #1](https://github.com/jchoqueb/qa_final/pull/1) `demo/falla-integracion` | Booking acepta 31 noches | ❌ Integración falla (IT-04); UI, smoke y deploy omitidos | QG-2 |
| [PR #3](https://github.com/jchoqueb/qa_final/pull/3) `demo/rompe-contrato` | Inventory renombra `available` → `isAvailable` | ❌ Verificación del proveedor falla ("missing key: available") y 6 pruebas de integración fallan | QG-3 (y QG-2) |
| [PR #2](https://github.com/jchoqueb/qa_final/pull/2) `demo/regresion-rendimiento` | 2 s adicionales al registrar una reserva | ✅ Integración, contrato y UI · ❌ smoke: p95 del flujo de reserva ≈ 2,1 s > 1,5 s | QG-5 |

El PR #2 demuestra que el pipeline bloquea por **rendimiento** aunque todas las funcionalidades sean correctas.

**Protección de rama:** `main` exige pull request, el check `Quality Gate` en verde y no admite excepciones para administradores. Con la regla activa, el PR #2 muestra el botón *Merge pull request* deshabilitado (captura `07-pr2-merge-bloqueado.png`); la configuración está en las capturas `08a`–`08d`.

**Despliegue:** el job de deploy solo corre en `main` tras el Quality Gate (en los PR se omite, captura `10a`). En la ejecución del PR #9, Render pasó a ejecutar el commit aprobado y el smoke posterior verificó interfaz, gateway, Inventory, Booking y la ausencia de hooks de prueba (capturas `10` y `10c`). La validación de configuración del job también se comprobó en la práctica: una variable mal configurada hizo fallar el deploy en lugar de reportarlo como exitoso. Ejecuciones: [GitHub Actions](https://github.com/jchoqueb/qa_final/actions). Capturas: [`evidencias/`](evidencias/).

### 12.4 Evaluación de los criterios de salida (§9.2)

| Criterio | Resultado |
|---|---|
| 100 % de pruebas unitarias, de integración, contrato y UI aprobadas o con fallos documentados como defectos conocidos | ✅ 30 pruebas aprobadas (7 + 10 + 6 + 7), con 69 casos (10 + 40 + 6 + 1 + 12); 5 defectos documentados con prueba ejecutable |
| Thresholds del smoke de rendimiento cumplidos | ✅ 5/5 (local y CI) |
| Riesgos Críticos y Altos con al menos una prueba ejecutada | ✅ 6/6 (y 9/9 del total de riesgos de producto) |
| Ningún defecto crítico abierto sin análisis y decisión documentada | ✅ DEF-05 (crítico) analizado en `defectos.md`; decisión: abierto por estar fuera del alcance de desarrollo, **bloqueante para un despliegue productivo** |
| Evidencias publicadas como artifacts | ✅ JUnit, pact, reporte Playwright, resultados k6 y log de la aplicación en cada ejecución |
| Tasa de pruebas inestables | ✅ 0 % en las ejecuciones realizadas (cada suite se ejecutó varias veces en local y al menos dos veces en CI sin variaciones de resultado) |
| Duración del pipeline < 15 min (§10.3) | ✅ 3–4,5 min por ejecución, incluido el despliegue y su verificación |

### 12.5 Conclusiones

1. **La estrategia guiada por riesgos fue efectiva:** cada riesgo de producto tiene cobertura y los cinco defectos encontrados corresponden a riesgos identificados antes de escribir las pruebas.
2. **Cada nivel aportó hallazgos que los otros no habrían detectado:** unitario (causa exacta de DEF-02 y DEF-03 en el cliente HTTP, en menos de 1 s), integración con stub (timeout, consistencia, y un mutante que solo IT-10 detectó), contrato (cambios de forma y formato del proveedor), UI (XSS) y rendimiento (gateway como cuello de botella).
3. **El sistema cumple holgadamente los objetivos de rendimiento de laboratorio**, pero el gateway limita la capacidad y el listado sin paginación no escala con el inventario.
4. **El pipeline bloquea la entrega ante fallos funcionales, de contrato y de rendimiento**, verificado con ejecuciones reales; con la rama protegida, ningún cambio llega a `main` sin aprobar el Quality Gate, y lo que lo aprueba se despliega y verifica automáticamente.
5. **Recomendación de liberación:** no desplegar en un entorno productivo hasta corregir DEF-05 (crítico) y DEF-02/DEF-03 (altos).

---

## 13. Riesgos del proyecto de pruebas

Riesgos que afectan a la capacidad de probar, no al usuario final de Reserva360. Se evalúan con P × I, ya que la detectabilidad no aplica de la misma forma a riesgos de proceso. Rangos: 6–9 Alta · 3–4 Media · 1–2 Baja.

| ID | Riesgo | P | I | Prioridad | Mitigación |
|---|---|---|---|---|---|
| RP-01 | **Pruebas no deterministas** por estado compartido en memoria: solo 2 habitaciones disponibles y cada reserva altera el estado global; sin control, los resultados dependen del orden de ejecución y la carga agota el inventario | 3 | 2 | Alta | Hooks `TEST_MODE` (reset/seed, sección 8), reset antes de cada prueba, ejecución serial; se mide con la tasa de pruebas inestables (sección 10.3) |
| RP-02 | Puertos ocupados en la máquina local | 2 | 2 | Media | Puerto del gateway configurable (`PORT`); verificación de salud como criterio de entrada |
| RP-03 | Diferencias entre el ambiente local (Windows) y CI (Linux) | 2 | 2 | Media | Dependencias fijadas con `npm ci`; el pipeline es la fuente de verdad para los Quality Gates |
| RP-04 | Resultados de rendimiento afectados por el hardware local | 3 | 1 | Media | Declarar especificaciones del equipo; comparar solo ejecuciones en las mismas condiciones |
| RP-05 | Dependencias de desarrollo con vulnerabilidades moderadas reportadas por `npm audit` | 1 | 1 | Baja | Riesgo aceptado: afectan solo a herramientas de prueba (transitivas de Jest), no al código ejecutado en la aplicación; se revisará en cada actualización |
| RP-06 | **Exposición de credenciales del despliegue** (deploy hook de Render) | 2 | 2 | Media | El hook se guarda solo como secreto de GitHub y Render tiene el Auto-Deploy desactivado. Se materializó una vez durante la configuración (hook guardado como variable pública); se detectó al revisar la ejecución, se regeneró el hook y se agregó una validación automática que rechaza esa configuración |
