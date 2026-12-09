# Presentación técnica – Reserva360

**¿Cómo se decide, con evidencia, si una aplicación está lista para producción?**

Proyecto final del módulo *QA Automation y Estrategias de Testing Modernas*. Autor: Juan Choque Baldiviezo.
Demo en línea: [qa-final.onrender.com](https://qa-final.onrender.com/).

---

## 1. El problema

Reserva360 es una aplicación de reservas de hotel formada por **tres servicios** que se comunican por HTTP:

```mermaid
flowchart LR
    U[Navegador] -->|:3000| G[Gateway y Frontend]
    G -->|/api/inventory| I[Inventory API :4001<br/>habitaciones y disponibilidad]
    G -->|/api/bookings| B[Booking API :4002<br/>reservas]
    B -->|1. ¿Está disponible?<br/>2. Bloquear habitación| I
```

Para crear una reserva, Booking llama **dos veces** a Inventory: primero pregunta si la habitación está disponible y luego la bloquea. Esa dependencia es el corazón del sistema y también su punto más frágil: si Inventory falla, se demora o cambia su respuesta, Booking deja de funcionar.

**Nuestro objetivo no fue programar la aplicación, sino responder una pregunta con evidencia:**

> ¿Reserva360 se puede liberar a producción?

Para responderla diseñamos una **estrategia de calidad**, la automatizamos y la conectamos a un **pipeline** que toma la decisión sin depender de la memoria de nadie.

---

## 2. Primero los riesgos

> **Concepto: testing guiado por riesgos.** Probar todo es imposible. Una estrategia madura empieza preguntando *¿qué podría salir mal y cuánto dolería?*, y dedica más esfuerzo a lo más peligroso.

Identificamos **9 riesgos** y los priorizamos con un método inspirado en **FMEA**:

**RPN = Probabilidad × Impacto × Detectabilidad** (cada factor de 1 a 3; el máximo es 27)

La *detectabilidad* es clave: un riesgo que nadie notaría sin una prueba automatizada sube de prioridad.

| Riesgo | RPN | Por qué es grave |
|---|---|---|
| **R-01** Inventory lento o caído | **27** | Booking lo llama sin límite de tiempo: si Inventory se demora, las reservas quedan colgadas |
| **R-02** Ruptura de contrato | 18 | Si Inventory renombra un campo, Booking rechaza todas las reservas sin dar error claro |
| **R-06** XSS almacenado | 18 | El listado inserta el nombre del cliente como HTML: un texto malicioso se ejecuta en el navegador de otros usuarios |

Resultado: 3 riesgos Críticos, 3 Altos, 2 Medios y 1 Bajo. **Cada prueba del proyecto existe porque mitiga uno de ellos**, y la relación completa riesgo → prueba está en la [matriz de trazabilidad](test-strategy.md#11-matriz-de-trazabilidad).

---

## 3. Un mapa de cinco niveles

> **Concepto: niveles de prueba.** Cada nivel responde una pregunta distinta. Repetir la misma verificación en todos los niveles cuesta tiempo sin aportar información.

| Nivel | Pregunta que responde | Herramienta | Pruebas (casos) |
|---|---|---|---|
| Unitario (selectivo) | ¿El cliente HTTP de Booking se comporta bien ante cada respuesta de Inventory? | Jest | 7 (10) |
| **Integración** | ¿Booking e Inventory funcionan juntos, también cuando algo falla? | Jest | 10 (40) |
| **Contrato** | ¿Inventory sigue entregando lo que Booking espera? | Pact | 6 (6) |
| **UI** | ¿El usuario puede reservar desde el navegador? | Playwright | 7 (12) |
| **Rendimiento** | ¿Responde a tiempo bajo carga? ¿Dónde se rompe? | k6 | 4 escenarios y 1 de quiebre |

Dos aclaraciones de vocabulario:

- Una **prueba** es un escenario (por ejemplo, *IT-04: datos inválidos*). Un **caso** es cada ejecución con datos concretos: IT-04 se ejecuta con 14 entradas inválidas distintas. Total: **30 pruebas y 69 casos**.
- En microservicios el riesgo está en la **comunicación entre servicios**, no dentro de cada función. Por eso el centro de la estrategia es integración y contrato, y las pruebas unitarias se usan solo donde aportan: el módulo que habla con Inventory.

## 4. Mención especial: pruebas unitarias

> **Concepto: prueba unitaria.** Verifica una pieza de código aislada del resto del sistema. Las dependencias externas (una base de datos, otro servicio) se reemplazan por **dobles de prueba** que responden lo que la prueba necesita. Por eso son las pruebas más rápidas y las que señalan con más precisión dónde está un error.

El enunciado no exigía pruebas unitarias. Las agregamos como **valor adicional**, pero con un criterio estricto: solo donde hay **lógica aislable que mitiga un riesgo Crítico o Alto**. Escribir unitarias para todo habría sumado cantidad sin sumar información.

La única pieza que cumple ambas condiciones es el **cliente HTTP de Booking**: el módulo que hace las dos llamadas a Inventory. Ahí se concentran tres riesgos: Inventory lento o caído (R-01), ruptura de contrato (R-02) y estado inconsistente (R-04).

En estas pruebas no se levanta ningún servidor: la función `fetch` se reemplaza por un doble que simula cada respuesta posible de Inventory (éxito, 404, 409, fallo de red, cuerpo corrupto).

| Indicador | Valor |
|---|---|
| Pruebas (casos) | 7 (10) |
| Duración | menos de 1 segundo |
| Cobertura del módulo | 100 % |
| Dónde corren | En el primer gate del pipeline, antes que cualquier otra suite |

**¿Qué aportan si ya existen pruebas de integración?** Precisión y velocidad. La integración muestra el **síntoma**; la unitaria señala la **causa exacta**:

| Defecto | Síntoma (integración) | Causa exacta (unitaria) |
|---|---|---|
| DEF-02 | Booking no responde si Inventory tarda 6 s | Cada llamada a `fetch` se hace sin límite de tiempo |
| DEF-03 | La habitación queda bloqueada sin reserva | El cliente rechaza la respuesta después de que Inventory ya bloqueó la habitación |

> **Técnica: probar las pruebas (*mutation testing*).** ¿Cómo sabemos que estas pruebas detectan errores de verdad? Introdujimos a propósito 6 errores en el cliente HTTP (cambiar el método, la ruta, la codificación, el manejo de errores...) y comprobamos que alguna prueba fallara cada vez. Resultado: **6 de 6 detectados**. Una cobertura del 100 % solo dice que el código se ejecutó; las mutaciones demuestran que las pruebas lo verifican.

---

## 5. Pruebas de integración

> **Concepto: prueba de integración.** Verifica que dos componentes reales colaboran correctamente, incluyendo qué pasa cuando uno de ellos falla.

Levantamos Booking e Inventory como procesos reales. Para simular fallas que no se pueden provocar a voluntad (una caída, una demora de 6 segundos, una respuesta corrupta) reemplazamos Inventory por un **stub**: un servidor falso que responde lo que la prueba necesita.

| Prueba | Qué verifica |
|---|---|
| IT-01 | Reserva exitosa: la reserva se crea **y** la habitación queda no disponible en Inventory |
| IT-02 / IT-03 | Habitación ocupada (409) o inexistente (404) |
| IT-04 | 14 datos inválidos: Booking los rechaza **sin llamar** a Inventory |
| IT-05 | Inventory caído: respuesta controlada 503, sin reserva fantasma |
| IT-07 | 5 reservas simultáneas de la misma habitación: exactamente **una** gana |

Una buena prueba verifica **efectos**, no solo el código HTTP: después de cada operación se consulta el estado de ambos servicios.

**Qué encontramos:**
- **DEF-02:** si Inventory se demora, Booking espera indefinidamente (confirma el riesgo R-01).
- **DEF-03:** ante una respuesta corrupta, la habitación queda bloqueada para siempre sin reserva asociada.

> **Técnica: defectos como pruebas ejecutables.** Cada defecto quedó escrito como una prueba `test.failing`, que describe el comportamiento correcto. Mientras el defecto existe, la prueba se reporta como esperada y el pipeline sigue verde; cuando alguien lo corrija, la prueba avisará para convertirse en una prueba normal.

---

## 6. Pruebas de contrato

> **Concepto: prueba de contrato (*consumer-driven*).** El consumidor (Booking) declara qué respuesta necesita del proveedor (Inventory). Esa declaración se guarda como un **contrato** y el proveedor real debe cumplirla.

```mermaid
flowchart LR
    C[Booking<br/>consumidor] -->|1. declara lo que espera| P[(Contrato<br/>pacts/*.json)]
    P -->|2. se verifica contra| I[Inventory real<br/>proveedor]
```

Escribimos **6 contratos** con Pact: disponibilidad (200), habitación inexistente (404), conflicto al reservar (409), reserva exitosa y la estructura de los errores.

**¿Por qué no basta con la integración?** Porque responden preguntas distintas. La integración necesita levantar ambos servicios a la vez; el contrato permite que **cada equipo verifique por separado**, antes de desplegar, que no rompe al otro.

**Demostración:** cambiamos a propósito el campo `available` de Inventory por otro nombre. El contrato falló señalando la causa exacta (*missing key: available*), mientras la integración mostró el impacto: todas las reservas rechazadas.

---

## 7. Pruebas de interfaz (UI)

> **Concepto: prueba end-to-end de UI.** Automatiza lo que haría una persona en el navegador: abrir la página, completar el formulario y leer el resultado.

Con Playwright escribimos 7 pruebas (12 casos) siguiendo buenas prácticas:
- **Selectores accesibles** (`getByLabel`, `getByRole`): se busca el elemento como lo encuentra un usuario, no por clases CSS que cambian.
- **Page Object:** la estructura de la página se describe una sola vez y las pruebas leen como una historia.
- **Sin esperas fijas** (`sleep`) y con datos restablecidos antes de cada prueba, para evitar resultados inestables.

**El hallazgo más grave del proyecto salió de aquí. DEF-05, XSS almacenado (crítico):** si alguien reserva con el nombre `<img src="x" onerror="...">`, ese código **se ejecuta en el navegador de todas las personas** que abren el listado de reservas.

Ninguna prueba de API lo habría detectado: la API guarda el texto correctamente; el problema aparece solo cuando el navegador lo muestra. **Por eso se necesitan varios niveles.**

---

## 8. Pruebas de rendimiento

> **Concepto: prueba de rendimiento.** Mide si el sistema responde a tiempo con muchos usuarios y encuentra el componente que se satura primero (el **cuello de botella**).

Con k6 modelamos usuarios realistas: **75 % consulta habitaciones y 25 % reserva**. Cada escenario tiene un objetivo distinto:

| Escenario | Pregunta | Carga |
|---|---|---|
| **Smoke** | ¿Funciona con carga mínima? | 1 usuario virtual, 1 min |
| **Load** | ¿Cumple con la carga esperada? | 20 usuarios, 6 min |
| **Stress** | ¿Cómo se comporta por encima de lo esperado? | escalones de 10 a 60 usuarios |
| **Spike** | ¿Sobrevive a un pico repentino? | de 5 a 40 usuarios en 10 s |

> **Concepto: threshold.** Un umbral que convierte una medición en una decisión de aprobado o fallido. Ejemplo: *el 95 % de las reservas debe responder en menos de 1500 ms (p95 < 1500 ms)* y *menos de 1 % de errores*.

**Resultados:** los cuatro escenarios cumplieron todos los thresholds, con **0 % de errores en más de 130 000 solicitudes**. En la carga esperada, el p95 de las consultas fue 22,3 ms frente a un objetivo de 800 ms.

**El aprendizaje más valioso:** el stress con 60 usuarios **no encontró el límite** (apenas ≈ 50 solicitudes por segundo). En lugar de ocultarlo, cambiamos el modelo de carga: una **prueba de punto de quiebre** que aumenta las solicitudes por segundo. Así apareció el cuello de botella:

| Componente | CPU cerca de 600 solicitudes/s |
|---|---|
| **Gateway** | **≈ 100 %** (saturado) |
| Inventory | ≈ 40 % |
| Booking | ≈ 0 % |

Además, pasar por el gateway multiplica por **≈ 5** la latencia de una consulta. El primer componente que limitará la capacidad es el gateway, no los servicios de negocio.

Detalle completo: [informe de rendimiento](informe-k6.md).

---

## 9. El pipeline decide

> **Concepto: Quality Gate.** Un control automático que **bloquea** la entrega si no se cumple un criterio de calidad. Sin bloqueo, una prueba solo informa; con bloqueo, decide.

Cada cambio propuesto (*pull request*) recorre este pipeline en GitHub Actions, ordenado del control más barato al más costoso:

```mermaid
flowchart LR
    V[QG-1<br/>Lint y unitarias] --> IT[QG-2<br/>Integración]
    V --> CC[QG-3<br/>Contrato]
    IT --> UI[QG-4<br/>UI]
    CC --> UI
    UI --> K[QG-5<br/>Smoke k6]
    K --> QG{Quality Gate}
    QG -->|aprobado, solo en main| D[Deploy a Render<br/>y verificación]
```

Para demostrar que los gates funcionan, introdujimos tres errores a propósito. **Cada uno fue bloqueado por un gate distinto:**

| Cambio con error | Qué pasó | Gate que bloqueó |
|---|---|---|
| PR #1: Booking acepta 31 noches | Falla una prueba de integración | QG-2 Integración |
| PR #3: Inventory renombra un campo | Se rompe el contrato | QG-3 Contrato |
| PR #2: la reserva tarda 2 s más | **Todas las pruebas funcionales pasan**, pero se supera el threshold | QG-5 Rendimiento |

El PR #2 es el caso más instructivo: sin pruebas de rendimiento en el pipeline, esa lentitud habría llegado a producción.

Dos piezas cierran el circuito:
- **Rama protegida:** GitHub no permite integrar en `main` sin el Quality Gate en verde, ni siquiera al administrador.
- **Despliegue continuo verificado:** solo lo que pasa el gate se despliega en Render. Luego el pipeline comprueba que la URL pública ejecuta **exactamente el commit aprobado** y que responde correctamente.

---

## 10. La respuesta y lo aprendido

**Cada nivel encontró algo que los demás no habrían visto:**

| Nivel | Hallazgo |
|---|---|
| Unitario | La causa exacta de DEF-02 (sin límite de tiempo) y de DEF-03 |
| Integración | Booking se cuelga si Inventory se demora; habitaciones bloqueadas sin reserva |
| Contrato | Rupturas de la API antes de desplegar |
| UI | XSS almacenado (crítico) |
| Rendimiento | El gateway es el cuello de botella; regresión de 2 s bloqueada |

En total, **5 defectos reales**, todos anticipados por el análisis de riesgos: 1 crítico, 2 altos, 1 medio y 1 bajo ([registro de defectos](defectos.md)).

**Respuesta a la pregunta inicial:**

> **Hoy, Reserva360 no se puede liberar a producción.** Primero deben corregirse DEF-05 (XSS), DEF-02 (falta de timeout) y DEF-03 (estado inconsistente). Después conviene escalar el gateway y paginar el listado de habitaciones.

Que la respuesta sea "no" **no significa que el proyecto fracasó**: significa que la estrategia funcionó. Encontró los problemas antes que los usuarios, y el pipeline impedirá que cualquier cambio futuro empeore la situación.

**Tres ideas para llevarse:**
1. **Empezar por los riesgos**, no por las herramientas: cada prueba debe justificar su existencia.
2. **Cada nivel de prueba responde una pregunta distinta**: ninguno reemplaza a los otros.
3. **Una prueba que no bloquea, solo informa.** La calidad se garantiza cuando el pipeline puede decir que no.

---

## Para profundizar

| Tema | Documento |
|---|---|
| Riesgos, niveles, Quality Gates y trazabilidad | [Test Strategy](test-strategy.md) |
| Resultados y análisis de rendimiento | [Informe k6](informe-k6.md) |
| Los 5 defectos con pasos para reproducirlos | [Registro de defectos](defectos.md) |
| Instalación, ejecución de las pruebas y capturas del pipeline | [README](../README.md) |
