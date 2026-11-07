# Learnish v2: informe final

Este informe cubre la v2 y, al final, la **[Versión 2.1](#versión-21)**. Las cifras de la v2 son las de su cierre; las vigentes están en la sección 2.1.

La app está terminada y en la rama `main`. Tiene servidor local con base de datos, la identidad visual «El álbum» con animaciones y gamificación, contenido original del B2 First revisado pregunta a pregunta, y todas las funciones que pediste en el cuestionario. La verifican 1.816 tests automáticos, una prueba del lanzador de punta a punta, una revisión visual en el navegador y una revisión doble ciega en tres rondas.

## Cómo empezar

1. Doble clic en **`LEARNISH.bat`**. La primera vez instala y prepara la app; después abre el navegador en `http://127.0.0.1:5317`.
2. Completa la bienvenida: tu nombre, la fecha del examen (o «Aún no lo sé») y el objetivo diario.
3. Opcional: para que Claude corrija tus Writing, ve a **Ajustes → Feedback con IA**, pega tu clave de Anthropic y acepta el envío.

Deja abierta la ventana negra mientras estudias. Para salir, ciérrala: la app se cierra limpia y guarda todo.

## Lo que pediste y en qué quedó

| Lo que pediste | Estado |
|---|---|
| Servidor local (Node + SQLite) que se arranca con doble clic | ✅ Fastify + SQLite, en el puerto 5317 y solo accesible desde tu PC. El `LEARNISH.bat` instala, compila, arranca y abre el navegador. Tus datos van en `data/`. |
| Contenido original estilo Cambridge, ~20 por tipo, y 2 simulacros | ✅ 129 tareas con 513 preguntas en el formato oficial, 2 simulacros completos con sus 4 papers, 14 fichas de gramática con mini-test, 4 guías y 120 tarjetas de vocabulario. |
| Listening con la voz del navegador y Speaking con grabación | ✅ La voz británica se probó de verdad en el navegador. Speaking graba con el micrófono y tiene temporizador por parte y autoevaluación. |
| Writing con rúbrica oficial e IA opcional | ✅ Autoevaluación con los 4 criterios, texto modelo y comentario. Con tu clave, también corrige Claude Opus 5.5, con un tope de 20 correcciones al día. |
| Identidad editorial nueva, animaciones y gamificación | ✅ «El álbum»: cada tarea completada es un cromo numerado. Hay XP, niveles con nombre propio, 25 insignias en láminas de bronce, plata, oro y holográfica, confeti, subida de nivel y rachas. Modos claro y oscuro, adaptada al móvil, y con opción de movimiento reducido. |
| Repaso de errores, flashcards, plan diario y teoría ampliada | ✅ Repaso con cajas de Leitner. «Qué toca hoy» se genera con tus puntos débiles y los días que faltan para el examen. |
| Ajustes y perfil, buscador y logros | ✅ El buscador se abre con Ctrl+K y busca en teoría, ejercicios y vocabulario. La página de logros reúne el álbum, las insignias y los niveles. |
| Solo cuenta el primer intento | ✅ La regla se aplica en la base de datos. Repetir da XP como repaso, pero no cambia tus estadísticas. |
| Git, tests, agentes en paralelo y commits sin atribución | ✅ Todos los commits son convencionales y ninguno lleva Co-Authored-By. |
| Limpieza | ✅ Borré el `package-lock.json` de la raíz. `app/` y la sección Pruebas siguen como estaban. |

## Cómo se verificó

| Verificación | Resultado |
|---|---|
| Tests del servidor (dominio, servicios, API, base de datos, contenido, lanzador) | 1.226 en verde |
| Tests del cliente (componentes, lógica, celebraciones, reproductores) | 575 en verde |
| E2E con Playwright y Edge contra el servidor real | 15/15 |
| Lint y validación estricta del contenido | 0 errores |
| `LEARNISH.bat` de punta a punta | Instala, compila, arranca en unos 3 s y sirve la app |
| Revisión visual en el navegador, en claro y oscuro | Bienvenida, armazón, Ctrl+K, Ajustes, Inicio, Logros, práctica con XP e insignias en vivo, Listening con la voz sonando y simulacros |
| Revisión de contenido | 6 revisores resolvieron cada pregunta sin mirar la clave. Encontraron 2 claves mal planteadas y muchas respuestas válidas que faltaban; todo está corregido y re-revisado. El registro de revisión está en `content/review-ledger.json`. |
| Revisión doble ciega del código (Judgment Day) | **Aprobado.** Dos jueces independientes revisaron todo el código en tres rondas. En la ronda 1 hubo 6 problemas confirmados por ambos y 8 encontrados por uno solo; se corrigieron los 14 con tests de regresión. En la ronda 2 quedó 1 confirmado (la pantalla de «Reanudar» descontaba tiempo tras recargar), que también se corrigió. En la ronda 3 no quedó ningún problema crítico ni real confirmado por ambos. Después, a petición tuya, se corrigieron los dos últimos detalles: el cursor que volvía a la pregunta 1 al reanudar el Listening y la pausa que se atascaba en modo examen con dos pestañas. Los dos jueces los verificaron y salió aprobado, sin regresiones. |

## Decisiones que tomé por mi cuenta

| Tema | Decisión y motivo |
|---|---|
| Modelos de los agentes | Usé Sonnet, como dice tu configuración, aunque el arquitecto recomendaba Opus para el contenido. Para compensar, el contenido pasó por dos rondas de revisión. |
| Motor de SQLite | La versión de `better-sqlite3` que eligió el arquitecto no trae binarios para Windows y necesita las herramientas de compilación de Visual Studio. Se usa el SQLite que trae Node 24, que era el plan de respaldo previsto; tiene búsqueda de texto completo (FTS5). |
| La Parte 1 cuenta para Reading | Según la tabla oficial de Cambridge, Reading son las Partes 1, 5, 6 y 7 (42 puntos) y Use of English las Partes 2 a 4 (28 puntos). Por eso los 5 componentes de la nota siguen ese reparto. |
| Fecha del examen | Ya no está fija en el código, porque la del 19/09/2026 ya pasó. Se elige en la bienvenida o en Ajustes. |
| Cronómetro del simulacro | Si recargas o cierras la página, el paper queda en pausa y no te descuenta el tiempo que estuviste fuera. En modo examen no puedes pausarlo a mano. |
| Tu progreso de la v1 | Se importan los días de estudio, la fecha y el borrador. Las estadísticas antiguas no, porque eran inflables y usaban 4 destrezas en vez de 5. |

## Desviaciones honestas

- **TDD:** el dominio (XP, niveles, rachas, Leitner, puntuación) se hizo con TDD estricto. En partes del validador de contenido, de los servicios y del cliente, los agentes escribieron el test a la vez que el código, en vez de verlo fallar primero. En la segunda iteración de arreglos sí se vio fallar cada test antes de arreglar.
- **Contenido:** la última tanda de retoques menores la comprobé yo por muestreo, sin una re-revisión completa.
- **Carpetas residuales:** `project/` quedó en disco solo con `node_modules` y `dist` antiguos (ya no se usa), y `app/` sigue intacta como pediste. Puedes borrar las dos a mano cuando quieras.

## Limitaciones conocidas

| Tema | Detalle |
|---|---|
| Clave de Anthropic | En la v2 se guardaba en texto plano. Desde la 2.1 se guarda cifrada (ver «Versión 2.1»). |
| Pruebas con hardware real | El micrófono se probó con simulaciones. La corrección con IA se probó con tests, sin una clave real porque tiene coste. Conviene que hagas una prueba manual de ambas. |
| Copias de seguridad | En la v2 la copia diaria se hacía solo al arrancar. Desde la 2.1 también se hace con la app abierta al cambiar de día. |
| Límite de tiempo del simulacro | Lo controla la app en el navegador; el servidor no lo impone. Para una app personal es suficiente. |
| Detalles menores | Hay algunos casos teóricos que no se pueden alcanzar desde la interfaz, como repasar una tarjeta varias veces por la API o validar el formato real del audio subido. Están documentados en la revisión. |

## Próximos pasos sugeridos

1. Haz una sesión de Speaking con tu micrófono y una corrección de Writing con tu clave.
2. Elige la fecha de tu examen para que el plan diario se ajuste.
3. Si quieres, borra a mano `project/` y `app/`.
4. Para ampliar el contenido, añade JSON en `content/` y valida con `npm run validate:content -- --strict`.

## Versión 2.1

La 2.1 añade 21 mejoras (R0 a R20) sin tocar lo que ya funcionaba. La especificación completa está en `docs/plan/MEJORAS.md`.

### Qué se construyó

| Mejora | Qué hace |
|---|---|
| R0 Menú plegable | Botón o tecla `[` desde 1280 px; se recuerda la elección. |
| R1 Ventana propia | `LEARNISH.bat` abre Edge sin barra de direcciones; instalable como aplicación. Sin service worker. |
| R2 Pronunciación | Altavoz en tarjetas de vocabulario y en ejemplos de teoría. |
| R3 Tamaño del texto en inglés | Pequeño, normal, grande o muy grande. |
| R4 Copia diaria con la app abierta | Se hace al cambiar de día, con un retraso máximo de 15 minutos. |
| R5 Accesibilidad | Contraste alto (automático o manual) y dos fallos de teclado y movimiento corregidos. |
| R6 Historial de Writing | Todas las entregas de cada tarea con la evolución de la nota. |
| R7 Tendencia de la escala | Nota estimada de cada simulacro sobre la escala Cambridge. |
| R8 Evidencia en Reading | Tras corregir Part 5 y 7, se subraya la frase que justifica la respuesta. |
| R9 Progreso en el tiempo | Cinco componentes por semana, tira de respuestas y estimación «¿Llegas al B2?». |
| R10 «Explícame este error» | Explicación breve con IA, con caché por pregunta y respuesta. |
| R11 Racha | Protectores (1 cada 7 días, máximo 2) y resumen de la semana anterior. |
| R12 Listening | Resalta la frase que suena y «Repetir frase». Solo en práctica. |
| R13 Hoja inferior | Los huecos del cloze se responden en una hoja en pantallas de menos de 768 px. |
| R14 Sonidos | Sintetizados, apagados por defecto. |
| R15 Recordatorio | Aviso a la hora elegida si falta el objetivo del día; funciona con la app abierta. |
| R16 Clave cifrada | DPAPI de Windows o, si no está disponible, AES-256-GCM. |
| R17 Más contenido | 35 tareas nuevas de Reading & Use of English: 8 por parte. |
| R18 Ejercicios generados | Con IA, sin revisar, fuera de estadísticas, cromos e insignias de acierto. |
| R19 Speaking con IA | Transcripción del navegador y feedback con IA. La pronunciación no se evalúa. |
| R20 Visita, retos y búsqueda | Visita guiada, 3 retos semanales y búsqueda que tolera erratas. |

### IA: opcional y con coste

Sin clave todo funciona. Con ella, cada función tiene su modelo y su tope diario:

| Función | Modelo | Tope al día | Coste por uso |
|---|---|---|---|
| Corrección de Writing | Claude Opus 5.5 | 20 | 0,07–0,17 US$ |
| Explicación de errores | Claude Haiku 5.5 | 30 | menos de 0,01 US$ |
| Ejercicios generados | Claude Opus 5.5 | 5 | 0,05–0,30 US$ |
| Feedback de Speaking | Claude Opus 5.5 | 10 | 0,05–0,15 US$ |

El peor día posible, con todos los topes agotados y las reparaciones de generación incluidas, ronda los 8 US$. El «Gasto estimado hoy» de Ajustes es una estimación calculada con los tokens y los precios por millón del código; la cifra real es la de tu cuenta de Anthropic.

### Privacidad y clave

- **Qué se envía:** solo lo que pides a la IA, y solo con el interruptor de consentimiento activado.
- **Transcripción de voz:** el navegador usa su servicio en línea (Microsoft en Edge, Google en Chrome), solo tras un consentimiento propio. Learnish no envía el audio a ningún otro sitio y guarda solo el texto.
- **Clave en disco:** cifrada con DPAPI para tu usuario de Windows; si DPAPI no está disponible, con AES-256-GCM y la clave local `data/secret.key`.
- **Migración:** en el primer arranque se cifra la clave y se quitan las copias en claro de las copias de seguridad antiguas. Restaurar una copia anterior a la 2.1 exige pegar la clave de nuevo.
- **Otro PC u otro usuario:** con AES, `data/secret.key` debe ir junto a la base de datos. Sin él, o con otro usuario de Windows, hay que pegar la clave otra vez.

### Verificación

- Lint: limpio.
- Tests del servidor: 2269, también con el driver `node:sqlite`. Cobertura: 97,8 % de sentencias y 91,2 % de ramas.
- Tests del cliente: 1094. Cobertura: 93,1 % de sentencias y 86,5 % de ramas.
- Validación estricta del contenido: 0 errores (27 avisos de estilo).
- E2E con Playwright y Edge contra el servidor real: 42/42.
- `LEARNISH.bat` real: abre la ventana propia de Edge; en un arranque sobre una base v1 la clave quedó cifrada con DPAPI y no quedó ningún `sk-ant-` en la base ni en las copias.
- Revisión visual: bienvenida y visita guiada, menú plegable, Ajustes, evidencia de Reading, «Explícame este error», hoja inferior en móvil, pronunciación, ejercicios generados, Listening y Progreso.
- Revisión doble ciega (Judgment Day), por separado para servidor y cliente:
  - **Cliente: aprobado.** En las rondas 1 y 2 se corrigieron todos los hallazgos confirmados por los dos jueces y los de un solo juez que resultaron reales. Algunos ejemplos: el micrófono ahora se corta de verdad al parar, ya no se pierde una toma, el consentimiento de voz se recuerda y la visita guiada es accesible. En la ronda 3 solo quedaron sugerencias.
  - **Servidor: aprobado.** Se corrigieron, entre otros:
    - la clave descifrada con el cifrador correcto;
    - DPAPI solo cuando hace falta;
    - la contabilidad de la IA y el escapado de los prompts;
    - el bloqueo de instancia frente a cierres bruscos y PIDs reutilizados;
    - un lanzador que vigila el bloqueo mientras espera.

    Después, a petición tuya, se corrigieron los mensajes del lanzador sobre el bloqueo:
    - cada mensaje nombra solo causas posibles;
    - el consejo de borrar `data\learnish.lock` va siempre condicionado a que no haya ninguna ventana de LEARNISH abierta;
    - si el archivo desaparece con la app abierta, se vuelve a crear sin pisar el de otra instancia.

    Dos jueces revisaron cada ronda de esos mensajes. La corrección final, que recrea el bloqueo también en discos sin enlaces duros (FAT32, exFAT, unidades de red), se verificó con tests y sin otra ronda de jueces, como acordamos. Lo que queda son casos teóricos.

### Qué es una estimación

- **Escala Cambridge de los simulacros y de la práctica:** estimada a partir de tus respuestas; no es una nota oficial.
- **«¿Llegas al B2?»:** mezcla tu último simulacro (60 %) y tu práctica de los últimos 30 días (40 %), y proyecta la tendencia hasta el examen. Se muestra siempre como «Estimación orientativa» y necesita datos de al menos tres componentes o un simulacro.
- **Gasto de IA:** estimado, como se explica arriba.
- **Feedback de IA:** orientativo. No cambia tus estadísticas ni tu XP.

### Limitaciones conocidas de la 2.1

| Tema | Detalle |
|---|---|
| Ejercicios generados | Sus claves no están revisadas. Por eso no cuentan en estadísticas, cromos ni insignias de acierto; puedes marcarlos como erróneos o borrarlos. |
| Transcripción | Depende del servicio en línea del navegador y no está garantizada. Siempre puedes escribir tú el texto. |
| Pronunciación | No se evalúa: el feedback de Speaking se basa solo en el texto. |
| Recordatorio | Solo funciona con Learnish abierto; Windows puede silenciar las notificaciones. |
| Otro puerto | Con `LEARNISH_PORT` el origen cambia, y los ajustes locales del navegador (menú plegado, avisos vistos) no se trasladan. |
| Sin service worker | La app instalada necesita el servidor local en marcha. |
| Bloqueo de instancia (`data/learnish.lock`) | Evita que un doble clic arranque dos veces. Si algún mensaje te pide borrar `data\learnish.lock`, hazlo solo cuando no haya ninguna ventana de LEARNISH abierta. |

### Pruebas manuales pendientes

No se pueden automatizar sin tu clave ni tu hardware:

1. Una explicación de error con tu clave real.
2. Una generación de ejercicio con tu clave real.
3. Un feedback de Speaking con tu clave real.
4. Micrófono y transcripción en Edge.

Tras ellas, el coste aparece en Ajustes.

## Documentos de referencia

| Documento | Para qué |
|---|---|
| `README.md` | Arranque y comandos |
| `docs/auditoria/AUDITORIA.md` | Auditoría de la v1 y datos oficiales del examen |
| `docs/plan/ARCHITECTURE.md` | Arquitectura, base de datos, reglas y API |
| `docs/plan/DESIGN.md`, `docs/plan/design-preview.html` | Sistema visual y de animación |
| `docs/plan/WORKPLAN.md` | Reparto del trabajo entre agentes |
| `docs/plan/MEJORAS.md` | Especificación de la versión 2.1 |
