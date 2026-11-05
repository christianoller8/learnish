# Auditoría de LEARNISH (B2 First Study Coach)

Auditoría completa "desde el principio hasta ahora" del código en `project/` (commit base `cfa4bc5`, 05/11/2026), contrastada con los dos PDFs de `docs/` y con la visión de la nueva versión.

## 1. Resumen ejecutivo

**Veredicto:** la base actual es una maqueta honesta y bien saneada (build correcto, lógica pura pequeña y reutilizable), pero **no es una base sobre la que construir la nueva versión**: hay que rehacer el modelo de datos, la arquitectura de la interfaz y, sobre todo, producir el contenido. Lo valioso es un puñado de funciones puras (fechas, racha, temporizador, normalización de respuestas) que conviene portar con tests.

| Lo que está bien | Lo que bloquea el objetivo |
|---|---|
| Build limpio (`npm run build`, 44 módulos, 186,7 kB / 59 kB gzip, 0,6 s). | Los simulacros son solo cronómetros y Listening/Speaking no tienen ejercicios (RDY-01). |
| Todas las correcciones previas se mantienen (sección 3.1). | Un único blob en `localStorage` sin identidad de ítems ni de intentos: no soporta repaso espaciado, "solo primer intento", XP ni logros (RDY-02). |
| Lógica de fechas/racha/temporizador correcta y a prueba de DST (verificada con scripts). | Cero tests, cero lint (TST-01, TST-02). |
| Las 5 preguntas de test, 5 de Open Cloze y 5 de Word Formation tienen la clave correcta. | Las claves de Key Word Transformations rechazan respuestas válidas y el formato no es el oficial (CON-01, CON-02). |
| Sin `dangerouslySetInnerHTML`; 0 vulnerabilidades en producción (`npm audit --omit=dev`). | El servidor local futuro abrirá superficie nueva (CSRF/DNS rebinding, clave de API) que hoy no existe (SEC-01, SEC-02). |

**Recuentos por severidad (57 hallazgos):** CRITICAL 2 · HIGH 7 · MEDIUM 24 · LOW 24. Más 1 nota informativa (INFO).

**Lo primero que hay que hacer** (detalle en la sección 5):

1. Fijar el modelo de datos (SQLite normalizado con intentos, ítems con id estable, tarjetas SRS) antes de escribir UI.
2. Definir el esquema de contenido y un validador automático; después producir el contenido (≈250 ítems + 30 textos/guiones).
3. Portar y testear la lógica pura (Vitest) antes de rehacerla en servidor/cliente.
4. Blindar el servidor local desde el primer commit (127.0.0.1, comprobación de `Host`/`Origin`, clave solo en servidor).

> Nota de fecha: el prompt original fijaba el examen el 19/09/2026. A fecha de la auditoría (05/11/2026) esa fecha ya pasó; el código ya admite fecha configurable y muestra "Tu fecha de examen ya pasó" (`Dashboard.jsx:20`), así que la nueva versión debe pedir la fecha en el primer arranque (RDY-08).

## 2. Tabla de hallazgos

Leyenda: **C**=CRITICAL, **H**=HIGH, **M**=MEDIUM, **L**=LOW. "(conocido)" = ya estaba en la lista de pendientes.

| ID | Sev | Título | Evidencia principal |
|---|---|---|---|
| RDY-01 | C | Simulacros sin preguntas; Listening y Speaking sin ejercicios (conocido) | `content.js:147-160`, `Simulacros.jsx:47` |
| RDY-02 | C | Modelo de estado incapaz de soportar SRS, primer intento, XP y logros | `state.js:138-171`, `App.jsx:19-23` |
| COR-01 | H | "Reintentar" en ejercicios tipeados vuelve a contar estadísticas (conocido) | `App.jsx:74-89` |
| CON-01 | H | Formato y nº de ítems distintos al examen oficial | `content.js:89-132` |
| CON-02 | H | Claves de Key Word Transformations incompletas: rechazan respuestas válidas | `content.js:126-132`, `answers.js:25-29` |
| ARQ-01 | H | `App.jsx` es un componente "dios" con 11-13 props por vista | `App.jsx:18-209` |
| TST-01 | H | Sin ningún test de lógica con fechas, temporizador y puntuación | `package.json:6-10` |
| SEC-01 | H | (Objetivo) API local sin protección de `Host`/`Origin`: cualquier web podría llamarla | n/a (futuro) |
| RDY-03 | H | Volumen y calidad del contenido a producir; pipeline inexistente | n/a (futuro) |
| COR-03 | M | Writing: cada edición cuenta como práctica nueva; fuera de rango = 0 % (conocido) | `App.jsx:94-105` |
| COR-04 | M | `localStorage` corrupto o parcial rompe la app (pantalla en blanco) | `state.js:187-195`, `main.jsx:5` |
| COR-05 | M | Simulacro abortado muestra "Reanudar" pero reinicia en la sección 1 | `state.js:120-134`, `Simulacros.jsx:23` |
| COR-06 | M | Los huecos en blanco no puntúan: se puede inflar la precisión | `answers.js:32-43`, `App.jsx:79` |
| COR-07 | M | "ejercicios completados" cuenta respuestas, no ejercicios (conocido) | `App.jsx:126` |
| COR-08 | M | "Qué toca hoy" es estático y nunca se reinicia por día | `state.js:150-155`, `App.jsx:40` |
| CON-03 | M | Open Cloze nº 5 admite varias palabras; Word Formation nº 4 ambiguo | `content.js:115,122` |
| CON-04 | M | Prompt de Writing incoherente con el formato de Parte 1 | `content.js:145` |
| CON-05 | M | Teoría de Writing contradice la guía (relato corto) y es muy escueta | `content.js:43-50,68-77` |
| ARQ-02 | M | Persistencia de blob completo por pulsación/segundo; sin migraciones | `App.jsx:21-23`, `state.js:3-4` |
| ARQ-03 | M | Estilos en línea: 149 `style={{` y 40 colores únicos repetidos 148 veces | `src/**/*.jsx` |
| UX-01 | M | Sin diseño responsive (sidebar de 250 px y rejillas fijas) | `Sidebar.jsx:16`, `Dashboard.jsx:15,41,47` |
| UX-05 | M | Flujo de práctica pobre: sin progreso, sin confirmaciones, spellcheck activo | `Practica.jsx:93,106-109` |
| A11Y-01 | M | Contraste insuficiente en texto secundario, botones teal y coral | sección 3.6 |
| A11Y-02 | M | Indicador de foco eliminado en inputs y textarea | `Practica.jsx:94,128`, `Topbar.jsx:8` |
| A11Y-03 | M | Feedback de respuestas no anunciado; opciones sin semántica de grupo | `Practica.jsx:42-60` |
| A11Y-04 | M | Sin landmarks ni enlace de salto; texto en inglés sin `lang="en"`; gráficos sin alternativa | `Sidebar.jsx`, `shared.jsx:23-69` |
| SEC-02 | M | (Objetivo) Gestión de la clave de Claude y coste | n/a (futuro) |
| SEC-03 | M | (Objetivo) Privacidad de redacciones y grabaciones | n/a (futuro) |
| TST-02 | M | Sin lint, formato, tipos, `engines` ni CI | `package.json` |
| RDY-04 | M | Listening con `speechSynthesis`: voces, fiabilidad y fidelidad al examen | n/a (futuro) |
| RDY-05 | M | Modelo de 4 destrezas frente a las 5 puntuaciones oficiales | `content.js:26-31` |
| RDY-06 | M | Build de un solo archivo y apertura por `file://` incompatibles con el servidor | `vite.config.js:7` |
| RDY-07 | M | Lanzador `.bat`, SQLite en Windows y copias de seguridad | n/a (futuro) |
| COR-09 | L | `studiedToday` y `daysLeft` no se refrescan tras medianoche | `App.jsx:119-124` |
| COR-10 | L | Latido obsoleto al recargar regala hasta ~1 min; pausas ilimitadas | `state.js:181-183` |
| COR-11 | L | "Comprobar" se activa con respuestas solo de signos y no hace nada | `Practica.jsx:76`, `App.jsx:79-80` |
| COR-12 | L | Racha: `lastStudyDate` futura o `streak` no numérico dan resultados raros | `state.js:29-40` |
| COR-13 | L | Se puede "estudiar" a mano, y finalizar un simulacro saltando secciones | `Dashboard.jsx:28-32`, `Simulacros.jsx:50` |
| COR-14 | L | Varias pestañas pisan el estado; el fallo al guardar es silencioso | `App.jsx:22` |
| COR-15 | L | `normalize`: apóstrofos `'s/'d`, tildes, cifras y variantes US/UK | `answers.js:5-22` |
| CON-06 | L | Nota sobre "if I were/was" y claves de test sin etiqueta léxica/gramatical | `content.js:105` |
| CON-07 | L | Ítems sin id estable, etiquetas, nivel ni explicación en los tipeados | `content.js:110-132` |
| CON-08 | L | `count` duplicado y exámenes idénticos; título del test fijo | `content.js:89-100,147-160`, `Practica.jsx:32` |
| ARQ-04 | L | Duplicación de estilos/botones; `Practica.jsx` con 3 IIFE de 141 líneas | `Practica.jsx:73-138` |
| ARQ-05 | L | Mezcla ES/EN en nombres; sandbox "Pruebas" dentro del producto | `Pruebas.jsx`, `content.js:6-18` |
| ARQ-06 | L | Higiene del repo: `app/` huérfano, `.atl/`, zip y sin README/`package.json` raíz | raíz |
| UX-02 | L | Sin router: el botón Atrás sale de la app; no hay enlaces profundos | `App.jsx:36` |
| UX-03 | L | Pluralización: "1 días", "0 días" | `Sidebar.jsx:35`, `Topbar.jsx:16`, `Dashboard.jsx:37` |
| UX-04 | L | Incoherencias de copy (Reiniciar/Reintentar, "Dashboard", género, "próximamente") | varios |
| UX-06 | L | Cronómetro sin avisos de tiempo ni confirmaciones al saltar o salir | `Simulacros.jsx:49-51` |
| A11Y-05 | L | Sin política de `prefers-reduced-motion` (necesaria con las nuevas animaciones) | n/a (futuro) |
| PERF-01 | L | Re-render completo y `JSON.stringify` global cada segundo y cada pulsación | `App.jsx:21-34`, `state.js:102` |
| PERF-02 | L | Google Fonts bloqueante y externa (privacidad y offline) | `index.html:7-11` |
| SEC-04 | L | `npm audit`: 7 avisos de herramientas de desarrollo (1 directo: Vite) | `package.json:16-19` |
| TST-03 | L | `state.js` importa `content.js` y mezcla `Date.now()` implícito | `state.js:1,69,79` |
| TST-04 | L | Sin `ErrorBoundary` ni registro de errores | `main.jsx` |
| RDY-08 | L | Fecha de examen original vencida; primer arranque debe pedirla | `App.jsx:118-122` |
| PERF-03 | INFO | Tamaño del bundle y tiempo de build correctos | build |

## 3. Detalle por área

### 3.1 Verificación de lo ya corregido (todo se mantiene)

| Corrección declarada | Resultado |
|---|---|
| Estadísticas iniciales falsas eliminadas | OK: `defaultState` parte de ceros (`state.js:141-146`); el estado v1 se borra (`state.js:176`). |
| Re-guardado de Writing no infla | OK por hash del texto (`App.jsx:98-102`), pero ver COR-03 (una edición mínima vuelve a contar). |
| Racha por día natural | OK. Probado: 23:59→00:01 = +1; hueco de 2 días = 1; 2 días después `currentStreak` = 0. |
| Historial = precisión diaria real | OK (`addResult`, `historyPoints`). |
| Temporizador por marcas de tiempo | OK: tras "dormir" 76 min pasa a la sección 2; tras 500 min cierra el simulacro. |
| Reinicio de test (MCQ) | OK: `mcqCounted` evita doble cómputo (`App.jsx:48-64`). |
| Coincidencia tolerante con contracciones | OK en el caso general (`don't`=`do not`, `can't`=`cannot`); huecos en COR-15. |
| `div` clicables a `button`, búsqueda desactivada, `SECTIONS`, `<title>`, README, barra del gráfico, clave de `key`, fecha configurable | OK. El README menciona "exam date" en `content.js`, ya obsoleto (ahora está en el estado). |

### 3.2 Correctitud y casos límite

**Fechas y zonas horarias.** `dateKey` usa día natural local y `daysBetween` usa `Date.UTC`, por lo que es inmune a DST (probado en Europe/Madrid, transiciones de marzo y octubre). `daysLeft` redondea la diferencia entre medianoches locales (`App.jsx:120`): correcto. Riesgos: nada se recalcula al pasar la medianoche con la pestaña abierta (COR-09); si el reloj retrocede o viaja entre zonas, `lastStudyDate` puede quedar en el futuro y la racha se queda congelada en el valor antiguo (`currentStreak` devuelve `s.streak` porque la diferencia negativa es ≤ 1) y `registerStudy` la reinicia a 1 (COR-12, verificado).

**Estadísticas.**
- COR-01 (HIGH). `retryTyped` pone `typedChecked=false` (`App.jsx:86-89`) y `checkTyped` vuelve a llamar a `addResult` (`App.jsx:82`). Simulación: 3 reintentos de 2/5 dan `{correct: 6, total: 15}`. Impacto: precisión y racha manipulables, y contradice la regla de "solo el primer intento". Recomendación: registrar intentos con marca `first_attempt` y agregar solo esos.
- COR-06 (MEDIUM). `scoreTyped` cuenta solo los huecos respondidos (`answers.js:35-41`): responder 1 de 5 y acertar da 100 %. En el examen real un hueco vacío vale 0. Recomendación: contar vacíos como fallo al comprobar (o exigir completar).
- COR-03 (MEDIUM). `saveWriting` guarda hash del texto normalizado; añadir una palabra y guardar cuenta otra "práctica". La métrica "precisión" de Writing es solo "¿dentro de 140-190?" (`App.jsx:103`), no mide calidad. Recomendación: sustituir por rúbrica de 4 criterios (0-5) y puntuar solo por envío final.
- COR-07 (MEDIUM). `exercisesCompleted` suma `stats.*.total` (respuestas, no ejercicios) en `App.jsx:126`.
- COR-08 (MEDIUM). Las 4 tareas de "Qué toca hoy" son texto fijo (`state.js:150-155`), no se reinician cada día, no se completan solas y no enlazan a nada.

**Temporizador.** La lógica de `endsAt`/`secondsLeft`/`settleTimer` es sólida. Hallazgos menores:
- COR-05 (MEDIUM). `abortExamState` conserva `examStatus: 'in_progress'` (`state.js:133`), la tarjeta dice "En curso" / "Reanudar" (`Simulacros.jsx:20,23`) pero `startExamState` siempre empieza en la sección 0 (`state.js:121-129`). Verificado.
- COR-10 (LOW). Al recargar se restaura el tiempo "a fecha del último latido" (`state.js:181-182`); con pestaña en segundo plano el latido puede ir retrasado (probado: 55 s de regalo). Además `settleTimer` registra el estudio en la fecha de `endsAt`, no en la actual (`state.js:87`), que puede ser un día anterior.
- COR-13 (LOW). "Siguiente sección" sin confirmación permite marcar un simulacro como "Completado" en 4 clics y sumar racha.

**Robustez de `localStorage` (COR-04, MEDIUM).** `loadInitialState` mezcla en superficial (`state.js:187-195`) y confía en que cada rama tenga forma válida. Probado: `stats.reading=null` se conserva y `pctOf` (`App.jsx:125`) lanzaría `TypeError`; `todayTasks` como texto rompe `todayTasks.map` (`App.jsx:40`); `mcqAnswers=null` rompe `Object.keys` (`App.jsx:62`); `streak:'3'` produce "31" al sumar. No hay `ErrorBoundary` (`main.jsx:5`), así que el resultado es pantalla en blanco hasta borrar el almacenamiento a mano. El JSON inválido sí se tolera (`try/catch`). Además no hay versión de esquema con migraciones: el único mecanismo es borrar (`state.js:176`).

**Concurrencia y errores de guardado (COR-14, LOW).** Dos pestañas se pisan (último escribe gana; no se escucha el evento `storage`). El `catch` vacío (`App.jsx:22`) oculta que el progreso no se está guardando (modo privado, cuota).

**Coincidencia de respuestas (COR-15, LOW).** Probado con `normalize`: `she's`→`shes` (≠ `she is`), `I'd`→`id`, `we'd`→`wed`, `ain't`→`ai not`, `café`→`caf`, `6` ≠ `six`, y `canceled` ≠ `cancelled`. Para tareas de huecos de una palabra no importa; para frases completas (CON-02) sí. Recomendación: lista explícita de variantes por ítem, eliminar tildes con `normalize('NFD')`, equivalencia de cifras/palabras en números pequeños, y mapa de ortografía US/UK.

**Otros.** COR-11: `hasAnswers` usa `.trim()` (`Practica.jsx:76`) pero `scoreTyped` usa `normalize`; una respuesta "???" activa "Comprobar" y no ocurre nada. COR-09: `studiedToday` se calcula en cada render, no por reloj. COR-12 y COR-13 descritos arriba.

### 3.3 Arquitectura y mantenibilidad

- **ARQ-01 (HIGH).** `App.jsx` (209 líneas) concentra estado, 19 acciones y derivados. Las vistas reciben hasta 13 props (Dashboard) y 11 (Practica). El estado mezcla datos de dominio (`stats`, `history`, `streak`) con estado de UI efímero (`activeSection`, `theoryOpenId`, `practice.currentType`, `writingText`), y todo se persiste junto. Recomendación: separar datos del dominio (servidor), estado de UI (router + estado local) y borradores (autoguardado aparte).
- **ARQ-02 (MEDIUM).** Un blob JSON se reescribe entero en cada cambio (`App.jsx:21-23`). Con historial, SRS y grabaciones esto deja de ser viable (se resuelve con el servidor).
- **ARQ-03 (MEDIUM).** 149 bloques `style={{...}}`, 148 literales hexadecimales (40 colores únicos; `#16413C` 16 veces, `#7A9490` 10), 24 apariciones de `'Poppins',sans-serif`. Cambiar la identidad visual con esta base obliga a tocar todos los archivos. Recomendación: tokens de diseño como variables CSS y CSS Modules (o Tailwind) desde el primer componente de la nueva identidad.
- **ARQ-04 (LOW).** `Practica.jsx` mezcla tres vistas en tres IIFE; el título "Multiple Choice Cloze" está fijo (`Practica.jsx:32`) en lugar de usar `currentTypeDef.title`; `getTypedItems` es un `if` por tipo (`content.js:138-143`); `MCQ_QUESTIONS` es global y no está ligado a un tipo.
- **ARQ-05 (LOW).** Nombres mezclan español e inglés (`Teoria`, `Practica`, `selectMcq`); `Pruebas` (sandbox personal) se distribuye en el producto y aparece en la navegación (`content.js:18`).
- **ARQ-06 (LOW).** Raíz del repo: carpeta `app/` solo con `node_modules` (huérfana), `.atl/` y `.claude/launch.json` versionados, un `.zip` de 177 kB versionado, sin README ni `package.json` en la raíz.
- **UX-02 (LOW).** `activeSection` en lugar de ruta: el botón Atrás del navegador abandona la app, no hay enlaces profundos ni historial por sección.

### 3.4 Exactitud del contenido (revisión ítem a ítem)

**Claves de respuesta y explicaciones existentes**

| Tipo | Ítem | Veredicto |
|---|---|---|
| MCQ | 1 `laughing` (can't help + -ing) | Correcta; explicación correcta. |
| MCQ | 2 `had` (pasado perfecto) | Correcta. |
| MCQ | 3 `were` | Correcta; matiz: "if I was" es habitual en habla informal (CON-06). |
| MCQ | 4 `where` | Correcta (`which` exigiría preposición). |
| MCQ | 5 `getting` (be used to + -ing) | Correcta. |
| Open Cloze | 1 `since`, 2 `for`, 3 `than`, 4 `anyone/anybody` | Correctas. |
| Open Cloze | 5 `better` | Ambigua: "the ___ you'll become" admite `better`, `stronger`, `faster`, `happier`...; solo se acepta `better` (verificado: `faster` = incorrecta). Debe tener un único hueco inequívoco (CON-03). |
| Word Formation | 1 `patience`, 2 `impressive`, 3 `decision`, 5 `carefully` | Correctas. |
| Word Formation | 4 `unexpected` | Clave válida, pero el contexto es mínimo y `expected` también es gramatical; reforzar con texto (CON-03). |
| Key Word | 1-5 | Las claves listadas son correctas, **pero incompletas** (CON-02). |

**CON-02 (HIGH): respuestas válidas rechazadas.** Con coincidencia exacta sobre frases completas, estas respuestas correctas devuelven `false` (verificado ejecutando `isTypedCorrect`):

| Ítem | Respuesta válida rechazada |
|---|---|
| 1 (NEED) | "There is no need for you to finish the report today" |
| 2 (SAW) | "I last saw my cousin six years ago"; "It was six years ago that I last saw my cousin"; "…was 6 years ago" |
| 4 (SO) | "He was so tired he couldn't keep working"; "…couldn't go on working" |
| 5 (DUE) | "They cancelled the match due to the storm"; "…was canceled…" |
| 3 (TOLD) | "She told her brother to not touch her computer" |

Esto genera falsos "incorrecto" frecuentes y desmotiva. El formato oficial evita el problema porque el candidato completa solo 2-5 palabras de una oración ya iniciada.

**CON-01 (HIGH): desviaciones frente al examen oficial** (ver sección 6):
- Open Cloze, Word Formation y MCQ Cloze: 5 ítems sueltos; el examen tiene **8 huecos por parte, sobre un texto continuo**.
- Key Word Transformations: 5 ítems de reescritura completa sin límite de palabras; el examen tiene **6 ítems, con la oración a medias y 2-5 palabras que incluyan la palabra clave sin modificarla**.
- MCQ Cloze: las 5 preguntas de muestra son de **gramática** (gerundio, tiempos, condicional, relativos); la guía describe la Parte 1 como **léxico** (idioms, colocaciones, phrasal verbs, matices).
- No hay prácticas de las Partes 5, 6 y 7 de Reading, ni de Listening, ni de Speaking.

**CON-04 (MEDIUM).** `WRITING_PROMPT` (`content.js:145`) mezcla "recibes un email de tu amigo Sam" (tarea de correo, Parte 2) con "escribe un ensayo para tu profesor" (Parte 1) y no incluye las **dos ideas dadas** ni indica **añadir una tercera idea propia**, que según la guía es obligatorio en el ensayo.

**CON-05 (MEDIUM).** Teoría de Writing (`content.js:48`) dice que la Parte 2 puede ser "carta/email, reseña, informe o relato corto". La guía enumera artículo, informe, reseña y correo/carta, y no incluye el relato corto; falta el **artículo** (con su registro distendido). La teoría de gramática (`content.js:70-77`) omite lo que la guía prioriza: contraste Present Perfect simple/continuo, pasados narrativos, futuros continuo/perfecto, pasiva de distanciamiento ("It is said that"), causativas (`have/get something done`) y `used to / be used to / get used to`. La teoría de Reading no da el nº de preguntas por parte.

**Resto de contenido.** CON-06: nota sobre "were/was". CON-07: ids numéricos por conjunto, sin etiqueta temática, nivel CEFR ni explicación en los tipeados (solo "Respuesta modelo"). CON-08: `count` está duplicado respecto a la longitud de los arrays (`content.js:90-97`) y los dos simulacros son idénticos.

**Hechos de formato del examen en la app (vs PDF).** Duraciones (75/80/40/14), 7 partes de Reading y 140-190 palabras son correctos. Discrepancias en sección 6.3.

### 3.5 UX/UI y copy en español

- **UX-01 (MEDIUM).** Sidebar fija de 250 px (`Sidebar.jsx:16`) y rejillas de 3-4 columnas fijas (`Dashboard.jsx:15,41,47`; `Practica.jsx:17`; `Teoria.jsx:28`) sin `@media`: por debajo de ~900 px el contenido se desborda o se comprime.
- **UX-05 (MEDIUM).** Práctica: sin contador "3/5", sin foco por pregunta, sin repaso de errores; "Reintentar" y "Reiniciar" borran respuestas sin confirmar; Enter no comprueba; los inputs tienen corrector ortográfico del navegador activo (marca las faltas y delata el error, en el examen real no existe): usar `spellCheck={false}`, `autoComplete="off"`, `autoCapitalize="off"`.
- **UX-03 (LOW).** "1 días" y "0 días" (`Sidebar.jsx:35`, `Topbar.jsx:16`, `Dashboard.jsx:37`); el Dashboard sí singulariza "Quedan 1 día" (`Dashboard.jsx:22`).
- **UX-04 (LOW).** Incoherencias: "Reiniciar" (test) vs "Reintentar" (huecos); "Dashboard" en inglés entre etiquetas en español; "Simulacro" vs "Examen"; masculino por defecto ("preparado"); "Examen FCE" / "B2 First" / "Cambridge B2 First" alternan; el texto "próximamente añadiremos las preguntas reales" aparece en producción (`Simulacros.jsx:47`); el avatar "Tú" y el buscador desactivado son relleno.
- **UX-06 (LOW).** El cronómetro no avisa de tiempos críticos (p. ej. 5 min y 1 min), permite pausas ilimitadas (el examen real no se pausa) y "Salir"/"Siguiente sección" no piden confirmación.
- **Positivo:** copy en tuteo coherente, estados vacíos útiles ("Sin datos todavía"), mensajes de primer uso claros.

### 3.6 Accesibilidad (WCAG 2.1 AA, lo básico)

**A11Y-01 (MEDIUM, pervasivo).** Ratios de contraste calculados (mínimo 4,5:1 texto normal; 3:1 texto grande):

| Uso | Colores | Ratio | Resultado |
|---|---|---|---|
| Texto de ayuda, placeholders, tareas hechas | `#9CA8A6` sobre `#FFFFFF` | 2,45 | Falla |
| Subtítulos de página y tarjetas | `#7A9490` sobre `#FFFFFF` | 3,25 | Falla |
| Racha en la barra superior | `#93B0AB` sobre `#FFFFFF` | 2,32 | Falla |
| Botones primarios (13 px, negrita) | `#FFFFFF` sobre `#1F9C90` | 3,38 | Falla |
| Texto sobre coral | `#FFFFFF` sobre `#FF7A7A` | 2,52 | Falla |
| Sub-etiqueta del recuadro de examen | `#7A9490` sobre `#EAF6F4` | 2,94 | Falla |
| Texto oscuro sobre amarillo | `#5A4200` sobre `#FFC542` | 6,01 | Pasa |
| Navegación | `#516663` sobre `#FFFFFF` | 6,12 | Pasa |

**A11Y-02 (MEDIUM).** `outline: 'none'` en los huecos, el textarea de Writing y el buscador (`Practica.jsx:94,128`, `Topbar.jsx:8`) sin sustituto de foco visible (2.4.7). Los botones conservan el foco nativo.

**A11Y-03 (MEDIUM).** El resultado de cada respuesta aparece sin `aria-live`; las opciones del test no forman un grupo (`role="radiogroup"`/`fieldset`) y, una vez respondidas, siguen siendo botones activos sin `disabled` ni `aria-disabled`; los `aria-label="Respuesta N"` no relacionan el hueco con la frase.

**A11Y-04 (MEDIUM).** No hay `<nav>`, `<main>` ni `<header>` (todo `div`); sin enlace de salto; `<html lang="es">` correcto, pero el texto de los ejercicios no lleva `lang="en"`; anillos, barras y gráfico de historial no tienen alternativa textual (solo `title`) ni `role="progressbar"`.

**A11Y-05 (LOW).** Aún no hay animaciones; con la nueva identidad (confetti, transiciones) hay que respetar `prefers-reduced-motion` y evitar destellos (2.3.1).

**Positivo:** `role="checkbox"` + `aria-checked` en tareas, `aria-current="page"` en navegación, `role="timer"` con etiqueta, iconos decorativos con `aria-hidden`, botones reales en todo lo clicable.

### 3.7 Rendimiento

- **PERF-01 (LOW).** `settleTimer` actualiza `lastTickAt` cada segundo (`state.js:102`), lo que re-renderiza `App` completo y reescribe todo el JSON en `localStorage` cada segundo durante un simulacro; ocurre lo mismo por cada pulsación en Writing. Irrelevante hoy (≈200 líneas de estado), pero escalará mal. Mitigación: guardar `lastTickAt` solo cada 5-10 s o al evento `visibilitychange`, y autoguardar borradores con debounce.
- **PERF-02 (LOW).** La hoja de estilos de Google Fonts bloquea el render y filtra cada visita a un tercero; sin conexión caen a la tipografía del sistema. Autoalojar las fuentes (`@font-face`, formato `woff2`).
- **PERF-03 (INFO).** 186,7 kB (59 kB gzip), build de 0,6 s, 44 módulos. Con servidor local, `vite-plugin-singlefile` deja de tener sentido (impide caché y división de código).

### 3.8 Seguridad y privacidad

**Hoy:** superficie mínima. React escapa el contenido, no hay `dangerouslySetInnerHTML`/`eval`, los datos son solo progreso de estudio. `npm audit --omit=dev`: 0. `npm audit` completo: 7 avisos (vite directo, alto; esbuild, postcss, nanoid, browserslist, source-map-js indirectos) que afectan al servidor de desarrollo, no al producto (SEC-04): subir a una versión mayor actual de Vite. Sin CSP (SEC-03 parcial).

**Con el backend (SEC-01 a SEC-03):**
- **SEC-01 (HIGH).** Un servidor en `http://localhost:PUERTO` es accesible desde cualquier página que el usuario abra en el navegador (CSRF y DNS rebinding): podría leer progreso, grabaciones, o gastar saldo de la API de Claude. Mitigaciones imprescindibles: escuchar solo en `127.0.0.1`, validar `Host` contra lista cerrada, exigir `Origin` propio en métodos con efectos, no habilitar CORS, token por arranque (cabecera) para endpoints sensibles, cabeceras de seguridad y CSP estricta (`default-src 'self'`), tamaño máximo de cuerpo.
- **SEC-02 (MEDIUM).** Clave de Claude solo en el servidor (`.env` fuera de Git con `.env.example`), jamás enviada al cliente ni escrita en logs; ruta de feedback con límite de longitud de texto, tope de `max_tokens`, límite de peticiones y tope de gasto diario; desactivar la función si no hay clave; manejo de errores y reintentos con espera.
- **SEC-03 (MEDIUM).** Las redacciones salen de la máquina hacia Anthropic: pedir consentimiento explícito en Ajustes y avisar. Las grabaciones de voz (con `MediaRecorder`) deben guardarse solo en disco local, con límite de tamaño y de duración, rutas saneadas (sin path traversal) y opción de borrado. El micrófono funciona en `localhost` (contexto seguro) pero no por IP de la red local en HTTP.

### 3.9 Testabilidad y herramientas

- **TST-01 (HIGH).** No hay tests, y la lógica con más riesgo es precisamente la que no se puede revisar a ojo: racha, DST, temporizador, normalización y conteo. En esta auditoría la verifiqué con scripts desechables; esos casos son el punto de partida de la suite (sección 4).
- **TST-02 (MEDIUM).** `package.json` solo tiene `dev`, `build`, `preview`. Faltan ESLint (con reglas de `react-hooks` y `jsx-a11y`), Prettier, `.editorconfig`, comprobación de tipos (TypeScript, o JSDoc con `tsc --checkJs`), `engines` (Node ≥ 22) y un `npm test`.
- **TST-03 (LOW).** `state.js` importa `content.js` (acopla lógica y datos); varias funciones aceptan `now` como parámetro (bien), pero `advanceSection`, `settleTimer`, `pauseTimer` y `resumeTimer` usan `Date.now()` por defecto y `App.jsx` llama a `Date.now()` en línea (`App.jsx:29,99`).
- **TST-04 (LOW).** Sin `ErrorBoundary` ni registro de errores; con servidor, añadir un log local rotativo.

### 3.10 Preparación para el objetivo

**RDY-01 (CRITICAL, conocido).** Los dos simulacros son temporizadores (`content.js:147-160`) y Listening/Speaking no se pueden practicar: la promesa central de la app no está cubierta.

**RDY-02 (CRITICAL).** El modelo actual guarda `stats {correct,total}` por destreza y claves de texto `tipo_idpregunta`. No guarda qué ítem se falló, cuándo, ni en qué intento. Faltan para: repaso de errores y SRS (necesitan historial por ítem), "solo cuenta el primer intento" (necesita intentos con bandera), XP/niveles/logros (necesitan eventos), plan diario inteligente (necesita fecha de próxima revisión y debilidad por tipo). Rehacerlo después de construir encima es costoso e irreversible.

**RDY-03 (HIGH).** Volumen estimado de contenido: cada simulacro completo exige 52 ítems de Reading and Use of English + 30 de Listening + 2 tareas de Writing + materiales de Speaking; dos simulacros = 164 ítems puntuables más ≈11 textos y ≈4 guiones de audio por simulacro (los monólogos de Listening Parte 2 duran 3-4 min). Más ≈20 ítems por tipo de práctica (≈80 con los 4 tipos actuales; ≈200 si se cubren todas las partes). Riesgos: originalidad (no copiar material de Cambridge), corrección de las claves (el contenido generado por IA contiene errores: verificación obligatoria), nivel B2 homogéneo, y mantenibilidad. Recomendación: esquema JSON/YAML versionado, validador automático (ids únicos, nº de ítems por parte, `answers` no vacío, palabra clave presente en la frase, longitud 2-5 palabras en KWT), campo `reviewed`, y revisión humana por muestreo.

**RDY-04 (MEDIUM).** `speechSynthesis`:
- Las voces dependen del sistema/navegador (Windows suele no traer voces en-GB/en-AU instaladas; Chrome ofrece voces de red que requieren Internet). Esperar a `voiceschanged` y fijar un orden de preferencia con degradación elegante.
- Se han observado cortes en enunciados largos en Chrome; trocear por frases y gestionar la cola.
- `pause/resume` no es fiable en todos los motores; implementar "reproducir de nuevo" cancelando y relanzando.
- "Cada audio suena dos veces" hay que imponerlo en la app, con pausa entre repeticiones.
- No reproduce acentos naturales, ruido ambiental ni solapamiento de voces; la fidelidad al examen real es limitada. Alternativa a evaluar: audios pregenerados en tiempo de construcción con TTS local neural (p. ej. Piper), que dan voces estables y duración conocida, a cambio de más peso y complejidad de contenido.

**RDY-05 (MEDIUM).** `SKILL_META` agrupa Reading y Use of English en "reading". La puntuación oficial promedia **cinco** resultados: Reading, Use of English, Writing, Listening y Speaking (sección 6.4). Para estimar la nota en la escala Cambridge hay que separarlos.

**RDY-06 (MEDIUM).** `viteSingleFile` y `base: './'` están pensados para abrir `dist/index.html` directamente; con servidor y rutas de API se necesita `base` coherente, caché, y ficheros multimedia (audio) fuera del HTML.

**RDY-07 (MEDIUM).** Servidor: `better-sqlite3` requiere binarios precompilados para la versión de Node (verificar en Node 24); la alternativa es `node:sqlite` incluido en Node ≥ 22.5 (comprobar su estabilidad en la versión instalada). Lanzador `.bat`: comprobar Node, instalar dependencias la primera vez, elegir puerto libre, impedir segunda instancia, abrir el navegador cuando el servidor responda, y apagar limpiamente. Datos: carpeta fuera del repositorio o ignorada, modo WAL, `PRAGMA user_version` para migraciones, exportación e importación a JSON y copia de seguridad automática (el fichero SQLite pasa a ser la única copia del progreso).

**RDY-08 (LOW).** Ver nota de fecha en el resumen.

## 4. Qué conservar / portar

| Elemento | Dónde | Decisión | Cambios necesarios |
|---|---|---|---|
| `dateKey`, `dayNumber`, `daysBetween` | `state.js:13-24` | **Portar tal cual** | Compartir entre cliente y servidor; guardar zona horaria del usuario en Ajustes; tests de DST. |
| `registerStudy`, `currentStreak` | `state.js:29-40` | **Portar** | Proteger contra fecha futura y valores no numéricos; guardar mejor racha y "congelaciones" si se desea. |
| `addResult` + `historyPoints` | `state.js:45-65` | **Portar la idea** | Sustituir por consulta SQL sobre intentos con `first_attempt=1`; mantener `historyPoints` para el gráfico. |
| Temporizador por marcas de tiempo (`endsAt`, `secondsLeft`, `settleTimer`, `pauseTimer`, `resumeTimer`, `remainingSeconds`) | `state.js:69-134` | **Portar** | Generalizar a cuenta atrás reutilizable (simulacro, partes de Speaking 1 min/30 s); decidir si hay pausa; guardar latido solo cada pocos segundos. |
| Política "al recargar, siempre en pausa, sin penalización" | `state.js:179-185` | **Conservar el criterio** | Aplicar a simulacros y grabaciones. |
| `normalize`, `isTypedCorrect` | `answers.js:5-29` | **Portar y ampliar** | Variantes explícitas, tildes, cifras, US/UK (COR-15); mantener expansión de contracciones con `n't`, `'m`, `'re`, `'ve`, `'ll`. |
| `scoreTyped` | `answers.js:32-43` | **Rehacer la regla** | Contar vacíos como fallo (COR-06); devolver detalle por hueco. |
| Lógica "solo primer intento" del test | `App.jsx:48-64` | **Portar el principio** | Pasa a tabla de intentos. |
| `countWords` y rango 140-190 | `content.js:134-136` | **Portar** | Contar guiones y números como el examen; usar solo como ayuda, no como nota. |
| Estructura de temas de Teoría y duraciones de papers | `content.js:33-87,147-160` | **Reutilizar como semilla** | Corregir y ampliar según sección 6; mover a datos versionados. |
| Cálculo de cuenta atrás al examen | `App.jsx:118-121` | **Portar** | Tests con DST; refrescar a medianoche. |
| `SkillRing`, `HistoryChart`, `ProgressBarRow`, `NavButton`, iconos | `shared.jsx`, `Icons.jsx` | **Descartar visualmente** | La identidad es nueva; solo conservar la idea de accesibilidad de botones reales. |
| `App.jsx` completo, `Pruebas`, `todayTasks`, botón "marcar estudiado" | varios | **Descartar** | Sustituir por plan diario calculado y racha automática. |

## 5. Recomendaciones priorizadas para la nueva versión

**Fase 0, decisiones y cimientos (antes de programar funciones)**
1. Escribir el esquema SQLite: `items`, `attempts(item_id, ts, answer, correct, first_attempt, mode)`, `srs_cards`, `sessions`, `exam_runs`, `recordings`, `essays`, `settings`, `xp_events`, `badges`. Migraciones con `PRAGMA user_version`. (RDY-02)
2. Decidir TypeScript (recomendado para el contrato API/BD, coste: curva y configuración) o JavaScript con JSDoc y `tsc --checkJs` (menos fricción, menos garantías). (TST-02)
3. Añadir ESLint (`react-hooks`, `jsx-a11y`), Prettier, `.editorconfig`, Vitest y Playwright; `npm test` obligatorio antes de cada commit. (TST-01, TST-02)
4. Limpiar la raíz del repo (borrar `app/`, decidir sobre `.atl/` y el zip, añadir README y `package.json` raíz con scripts `start`/`build`/`test`). (ARQ-06)
5. Definir tokens de diseño (colores con contraste verificado, tipografía autoalojada, espaciado, movimiento) antes de crear componentes. (ARQ-03, A11Y-01, PERF-02)

**Fase 1, servidor, seguridad y datos**
6. Servidor Node con SQLite, `127.0.0.1`, validación de `Host`/`Origin`, token por arranque, CSP, límites de cuerpo, validación de entrada con un esquema (zod o similar). Servir `dist/` y `/api` en un único puerto. (SEC-01, RDY-06)
7. Lanzador `.bat` robusto y exportación/importación/copia de seguridad en JSON. (RDY-07)
8. Importador único desde `b2prep_state_v2`: aprovechar `examDate`, `streak`/`lastStudyDate` y quizá el texto del borrador; descartar estadísticas antiguas (poco fiables y de otro modelo). (COR-04)

**Fase 2, contenido (ruta crítica de todo el proyecto)**
9. Definir el esquema de contenido, el validador y el flujo de revisión; empezar por los 4 tipos de Use of English con formato oficial (8 huecos sobre texto; KWT con oración a medias y 2-5 palabras). (CON-01, CON-02, RDY-03)
10. Cada ítem con id estable (`uoe-kwt-0007`), etiqueta temática, nivel, explicación en español y variantes aceptadas. (CON-07)
11. Después, Reading Partes 5-7, Listening (Partes 1-4 con guion), Writing (Parte 1 con dos ideas dadas y espacio para la propia; Parte 2 con 3 opciones), Speaking (4 partes, láminas de foto, tareas de diagrama).

**Fase 3, núcleo de estudio**
12. Práctica por tipo con "primer intento" real, repaso de errores, SRS (algoritmo tipo SM-2 simplificado), tarjetas de vocabulario, plan diario calculado desde debilidades y fecha de examen. (COR-01, COR-06, COR-08)
13. Simulacros con el formato real: tiempos 75/80/40/14, sin pausa por defecto (opción de "modo práctica" con pausa), avisos de tiempo, estimación de nota en la escala 140-190 con cinco destrezas y aviso de que es una estimación. (RDY-05, COR-05)

**Fase 4, producción oral y escrita**
14. Writing: rúbrica de 4 criterios (0-5) en autoevaluación y feedback opcional de Claude por servidor con salida estructurada. (SEC-02, SEC-03)
15. Speaking: grabación con `MediaRecorder`, cuentas atrás por parte, autoevaluación con 4 criterios de la guía, y reproducción de la propia grabación. Sin reconocimiento de voz automático (la Web Speech API depende de servicios externos).
16. Listening con `speechSynthesis` y reproducción doble forzada (y evaluar audios pregenerados). (RDY-04)

**Fase 5, identidad y gamificación**
17. Nueva identidad editorial con animaciones; XP, niveles, insignias y confeti calculados en servidor a partir de eventos (no de contadores). Respetar `prefers-reduced-motion`. Diseñar el XP para que reintentar no lo infle. (A11Y-05, COR-01)
18. Búsqueda real, ajustes y perfil, router con rutas, layout responsive, estados de error y carga. (UX-01, UX-02)

**Siempre:** accesibilidad desde el primer componente (landmarks, foco visible, `aria-live` para feedback, `lang="en"` en el texto inglés, contraste AA).

**Riesgos principales:** (1) tiempo de producción y verificación de contenido, (2) calidad del Listening con TTS, (3) coste y privacidad del feedback con Claude, (4) exposición del servidor local, (5) alcance de la gamificación frente al estudio real, (6) cambios de formato oficiales (ver 6.5).

## 6. Datos oficiales del examen extraídos de los PDFs

Fuente: `docs/Guía Examen Cambridge B2 First.pdf` ("la guía"). El segundo PDF (`Pruebas de Inglés en Línea.pdf`) trata de otras pruebas en línea (EF SET, Linguaskill, DET, IELTS...); solo aporta equivalencias aproximadas del nivel B2 (EF SET 51-60, TOEFL iBT 87-109, IELTS 5,5-6,5, DET 120-125) y no contiene formato del B2 First. Las etiquetas **[no PDF]** marcan datos que no están en los PDFs y deben verificarse.

### 6.1 Papers, partes y tipos de tarea

| Paper | Duración | Partes | Preguntas | Peso | Puntos brutos |
|---|---|---|---|---|---|
| Reading and Use of English | 1 h 15 min (75) | 7 | 52 | 40 % | Reading 42 + Use of English 28 |
| Writing | 1 h 20 min (80) | 2 | 2 tareas | 20 % | 40 (2 × 20) |
| Listening | ≈ 40 min | 4 | 30 | 20 % | 30 (1 por ítem) |
| Speaking | 14 min por pareja (20 si es trío) | 4 | n/a | 20 % | 60 |

| Paper | Parte | Tarea | Ítems | Puntos por ítem |
|---|---|---|---|---|
| R&UoE | 1 | Multiple-choice cloze (léxico: idioms, colocaciones, phrasal verbs, matices) | 8 huecos | 1 (Reading) |
| R&UoE | 2 | Open cloze (preposiciones, artículos, pronombres, conjunciones) | 8 huecos | 1 (UoE) |
| R&UoE | 3 | Word formation (palabra raíz al final de la línea; prefijos y sufijos) | 8 huecos | 1 (UoE) |
| R&UoE | 4 | Key word transformations: reescribir con la palabra clave **sin alterarla**, usando **2 a 5 palabras** | 6 | hasta 2 (UoE) |
| R&UoE | 5 | Texto largo con opción múltiple (detalle, actitud, propósito, inferencia) | 6 | 2 (Reading) |
| R&UoE | 6 | Gapped text: 6 oraciones extraídas, presentadas desordenadas con **1 distractor** | 6 | 2 (Reading) |
| R&UoE | 7 | Multiple matching: 10 afirmaciones con secciones de un texto largo o varios cortos (scanning) | 10 | 1 (Reading) |
| Writing | 1 (obligatoria) | Essay argumentativo: título + 2 ideas dadas, y el candidato **debe añadir una 3.ª idea propia** | 1 | 20 |
| Writing | 2 (elegir 1) | Una de 3 opciones (4 en la versión for Schools): artículo, informe, reseña, correo/carta | 1 | 20 |
| Listening | 1 | 8 extractos breves independientes (≈30 s), una pregunta de opción múltiple cada uno (función, acuerdo, propósito, actitud) | 8 | 1 |
| Listening | 2 | Monólogo de 3-4 min; completar oraciones con 1-3 palabras literales | 10 | 1 |
| Listening | 3 | Multiple matching: 5 monólogos breves, tema común, 8 opciones (incluye 3 distractores) | 5 | 1 |
| Listening | 4 | Conversación larga o entrevista, opción múltiple | 7 | 1 |
| Speaking | 1 | Entrevista con el interlocutor (estudios, aficiones, rutinas): 2 min | n/a | n/a |
| Speaking | 2 | Long turn: 1 min cada candidato comparando 2 fotos y respondiendo una pregunta; el compañero responde en 30 s | n/a | n/a |
| Speaking | 3 | Tarea colaborativa con diagrama (opiniones, evaluar opciones, llegar a acuerdo): 3 min | n/a | n/a |
| Speaking | 4 | Discusión abierta liderada por el interlocutor sobre el tema anterior: 4 min | n/a | n/a |

Comprobación aritmética con la guía: 8+8+8+6+6+6+10 = **52**; 8+10+5+7 = **30**; Reading 8×1 + 6×2 + 6×2 + 10×1 = **42**; UoE 8 + 8 + 6×2 = **28**.

Otros datos de la guía: Listening: todos los audios suenan **dos veces**, con acentos británico, estadounidense y australiano. Reading: 2.200-2.500 palabras de lectura en total. Writing: 140-190 palabras por composición; salirse del rango penaliza. Speaking: dos examinadores (interlocutor y evaluador que no habla); siempre presencial y cara a cara, incluso con el examen digital.

### 6.2 Puntuación

- **Cambridge English Scale:** 140-190. Aprobado B2: **160**.

| Escala | Grado | Nivel |
|---|---|---|
| 180-190 | A | C1 |
| 173-179 | B | B2 |
| 160-172 | C | B2 |
| 140-159 | n/a | Certificado de nivel B1 |
| < 140 | n/a | Sin certificado |

- **Fórmula:** media aritmética de **cinco** resultados: (Reading + Use of English + Writing + Listening + Speaking) / 5. Hay **compensación**: no hace falta aprobar cada parte.
- **Writing:** 4 subescalas, cada una 0-5: **Content, Communicative Achievement, Organisation, Language**. Cada tarea sobre 20; total 40.
- **Speaking** (total 60): evaluador con 4 criterios sobre 5, multiplicado por 2 (**Grammar and Vocabulary, Discourse Management, Pronunciation, Interactive Communication**) = 40; el interlocutor da un **Global Achievement** sobre 5, multiplicado por 4 = 20.
- **Umbrales orientativos para un 160** (la guía los cita de una calculadora de terceros, **no oficiales**): Reading ≈ 24/42, Use of English ≈ 18/28, Writing ≈ 24/40, Listening ≈ 18/30, Speaking ≈ 36/60; es decir, ≈ 57-64 % por destreza.

### 6.3 Contradicciones entre la app y la guía

| # | La app dice | La guía dice | Acción |
|---|---|---|---|
| 1 | Writing Parte 2: carta/email, reseña, informe o **relato corto** (`content.js:48`) | Artículo, informe, reseña, correo/carta; sin relato | Corregir la teoría y añadir "artículo" (CON-05). |
| 2 | Writing Parte 1: ensayo "a partir de una pregunta y dos ideas dadas" (`content.js:46`) | Además, el candidato debe **añadir una tercera idea propia** | Completar la teoría y el prompt (CON-04). |
| 3 | Prompt de Writing: "email de tu amigo Sam" + ensayo al profesor (`content.js:145`) | Parte 1 = essay con título y 2 ideas | Reescribir el prompt. |
| 4 | Práctica de Word Formation, Open Cloze y MCQ Cloze: 5 ítems | 8 huecos por parte, texto continuo | Rehacer en formato texto de 8 huecos (CON-01). |
| 5 | Key Word Transformations: 5 ítems, reescritura completa | 6 ítems; oración a medias; 2-5 palabras con la palabra clave sin alterar | Rehacer con el formato oficial (CON-01, CON-02). |
| 6 | Cinco ítems de MCQ "Cloze" de gramática | Parte 1 evalúa léxico (idioms, colocaciones, phrasal verbs) | Sustituir por ítems léxicos. |
| 7 | 4 destrezas en estadísticas (Reading incluye Use of English) | La nota promedia 5 resultados | Separar Reading y Use of English (RDY-05). |
| 8 | `EXAMS`: 75 + 80 + 40 + 14 minutos | Mismos tiempos (75, 80, ≈40, 14) | Sin contradicción; añadir que Speaking es presencial y por pareja. |
| 9 | Teoría Reading: "Partes 5-7: ... encaje de frases y localización" sin recuentos | 6, 6 y 10 ítems | Añadir recuentos. |

Inconsistencias internas de la guía a tener en cuenta:
- Afirma que las pruebas escritas y auditiva suman "tres horas y media", pero sus propios tiempos suman 75 + 80 + 40 = 195 min (3 h 15 min); con Speaking, 209 min. Usar la suma de los tiempos de cada paper.
- Las duraciones de Speaking que da (2 + 3 + 4 min) no incluyen la Parte 2 y no suman 14. **[no PDF]** El manual oficial, según el conocimiento del auditor y sin poder verificarlo aquí, reparte 2 + 4 + 4 + 4 min; confirmar antes de fijar los cronómetros de la Parte 3 y Parte 2.

### 6.4 Implicaciones directas para el diseño

- Modelo de puntuación con cinco destrezas; mostrar la nota como **estimación** (140-190) con las ponderaciones de Part 5/6 (×2) y Part 4 (hasta 2 puntos).
- Ítems de KWT con campo de 2-5 palabras y comprobación de que contiene la palabra clave; puntuación 0-2 por ítem (2 puntos si la respuesta es completa y correcta; con comprobación automática por variantes y opción de "marcar mi respuesta como válida").
- Listening: 30 ítems, cada audio dos veces; Part 3 con 8 opciones y 3 sobrantes; Part 2 con 1-3 palabras literales.
- Writing: contador de palabras 140-190 y rúbrica de 4 criterios 0-5; Speaking: cuentas atrás por parte y autoevaluación con 4 criterios + Global Achievement.

### 6.5 Vigencia del formato

La guía cita fuentes de 2025-2026 y describe el formato digital vigente desde abril de 2024 (mismo nivel y titulación que el de papel; resultados en 5-10 días laborables frente a 4-6 semanas en papel; contador de palabras automático en Writing; Speaking siempre presencial). **[no PDF]** El auditor tiene constancia de que Cambridge ha anunciado una revisión del formato de B2 First para 2026 que podría cambiar el número de partes o ítems; no se ha podido comprobar sin conexión. Antes de producir el contenido de los simulacros, contrastar los recuentos de la sección 6.1 con el manual oficial vigente (Cambridge "B2 First Handbook for teachers") y fijar en el esquema de contenido una versión de formato (`format_version`).

## 7. Anexo: método y evidencias

- Archivos leídos: todo `project/src`, `index.html`, `vite.config.js`, `package.json`, `README.md`, `prompt-diseno-app.md`, cabecera del prototipo `docs/diseño-a-incorporar/Cambridge B2 Prep.dc.html` (misma estructura que la app actual; fecha objetivo 19/09/2026, `localStorage`) y los dos PDFs (texto extraído con `pdftotext`).
- `npm run build`: correcto, 44 módulos, `dist/index.html` 186,7 kB (59,2 kB gzip), 0,6 s. `dist` está en `.gitignore`, sin cambios en archivos versionados.
- Scripts desechables (solo en la carpeta temporal de la sesión): casos de racha y DST, `normalize` con 22 cadenas, 12 respuestas alternativas de KWT, ambigüedad de Open Cloze, simulación de reintentos, temporizador tras suspensión, `abortExamState` y corrupción de `localStorage`, y cálculo de contraste WCAG.
- Limitación: no se ha ejecutado la app en un navegador ni con lector de pantalla; los hallazgos de accesibilidad proceden del código y de ratios calculados.
