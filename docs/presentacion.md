# Presentación técnica – Reserva360

**¿Cómo se decide, con evidencia, si una aplicación está lista para producción?**

Proyecto final del módulo *QA Automation y Estrategias de Testing Modernas*. Autor: Juan Choque Baldiviezo.
Duración: 12 minutos. Demo en línea: [qa-final.onrender.com](https://qa-final.onrender.com/).

| # | Tema | Tiempo |
|---|---|---|
| 1 | El problema | 1 min |
| 2 | Primero los riesgos | 1,5 min |
| 3 | Un mapa de cinco niveles | 1 min |
| 4 | Pruebas de integración | 1,5 min |
| 5 | Pruebas de contrato | 1 min |
| 6 | Pruebas de interfaz (UI) | 1 min |
| 7 | Pruebas de rendimiento | 2 min |
| 8 | El pipeline decide | 1,5 min |
| 9 | La respuesta y lo aprendido | 1,5 min |

---

## 1. El problema (1 min)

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

## 2. Primero los riesgos (1,5 min)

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

## 3. Un mapa de cinco niveles (1 min)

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

---

## 4. Pruebas de integración (1,5 min)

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

## 5. Pruebas de contrato (1 min)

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

## 6. Pruebas de interfaz (UI) (1 min)

> **Concepto: prueba end-to-end de UI.** Automatiza lo que haría una persona en el navegador: abrir la página, completar el formulario y leer el resultado.

Con Playwright escribimos 7 pruebas (12 casos) siguiendo buenas prácticas:
- **Selectores accesibles** (`getByLabel`, `getByRole`): se busca el elemento como lo encuentra un usuario, no por clases CSS que cambian.
- **Page Object:** la estructura de la página se describe una sola vez y las pruebas leen como una historia.
- **Sin esperas fijas** (`sleep`) y con datos restablecidos antes de cada prueba, para evitar resultados inestables.

**El hallazgo más grave del proyecto salió de aquí. DEF-05, XSS almacenado (crítico):** si alguien reserva con el nombre `<img src="x" onerror="...">`, ese código **se ejecuta en el navegador de todas las personas** que abren el listado de reservas.

Ninguna prueba de API lo habría detectado: la API guarda el texto correctamente; el problema aparece solo cuando el navegador lo muestra. **Por eso se necesitan varios niveles.**

---

## 7. Pruebas de rendimiento (2 min)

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

## 8. El pipeline decide (1,5 min)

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

## 9. La respuesta y lo aprendido (1,5 min)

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

### Preguntas frecuentes

**¿Por qué tan pocas pruebas unitarias?**
Se aplicaron solo donde hay lógica aislable que mitiga un riesgo Crítico o Alto: el cliente HTTP de Booking. Son 7 pruebas que corren en menos de 1 segundo y cubren el 100 % de ese módulo. El resto del riesgo está en la colaboración entre servicios, que se cubre con integración y contrato.

**¿No son demasiados casos de integración (40)?**
Son 10 pruebas, una por escenario de riesgo. Los 40 casos salen de ejecutar algunas con varios datos (*data-driven testing*): solo IT-04 aporta 18. Una prueba, muchos datos, sin duplicar código.

**¿Cómo saben que las pruebas realmente detectan errores?**
Se probaron a sí mismas con **mutaciones**: se introdujeron errores a propósito en el código y se comprobó que alguna prueba fallara. Las pruebas unitarias detectaron las 6 mutaciones del cliente HTTP, y Pact detectó los 4 cambios incompatibles de Inventory.

**¿Modificaron la aplicación?**
Solo para hacerla verificable, sin cambiar la lógica de negocio: rutas de prueba que existen únicamente en modo de pruebas, la extracción del cliente HTTP a un módulo propio y una ruta `/api/version` para verificar el despliegue. Los defectos **no** se corrigieron, a propósito: el objetivo era evaluar la calidad y recomendar.

**¿Por qué no hicieron pruebas de carga contra Render?**
Porque es un plan gratuito con recursos compartidos: se mediría la infraestructura de Render, no la aplicación. La carga se ejecuta en un ambiente controlado (local y CI); contra Render solo se ejecuta una verificación funcional.

**¿El XSS no queda expuesto en la demo pública?**
Sí, y es una decisión consciente: los datos están en memoria y se borran al reiniciar. Precisamente por eso DEF-05 bloquea un despliegue productivo.

**¿Qué limitaciones tiene el trabajo?**
k6 corre en la misma máquina que la aplicación, los thresholds son objetivos de laboratorio y la demo usa un plan gratuito. Están declaradas en la [Test Strategy](test-strategy.md) y en el [informe k6](informe-k6.md), junto con cómo se resolverían.
