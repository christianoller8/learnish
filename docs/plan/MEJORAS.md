# LEARNISH v2.1 — Mejoras: especificación, contratos y reparto

La v2.1 añade 21 mejoras (R0–R20) a una app terminada sin romper nada de lo que hay. Este documento fija, para cada mejora, el comportamiento, los datos, las reglas, la API, el cliente, los tests y la aceptación; después, lo que un agente CONTRACTS deja en `main` antes de trabajar en paralelo; y por último el reparto en worktrees, el orden de integración, los E2E y los riesgos.

> **Precedencia.** Donde este documento choque con `docs/plan/ARCHITECTURE.md` o `docs/plan/DESIGN.md`, gana este. Lo que no está aquí sigue como en esos dos documentos. Ningún agente edita `docs/`.

## Decisiones en 2 minutos

| Tema | Decisión |
|---|---|
| Datos | Una sola migración aditiva `002_v21.sql`: columnas con valor por defecto, tablas nuevas, ninguna reconstrucción. Copia previa con el mecanismo actual (`pre-migration-v1-…`). |
| Ventana propia (R1) | El lanzador abre `msedge.exe --app=<url>` si encuentra Edge en sus rutas estándar; si no, el navegador por defecto. Manifiesto PWA e iconos PNG del cromo «B2». **Sin service worker**: la app solo vive con el servidor local y un SW arriesga servir compilaciones viejas. |
| IA (R10, R18, R19) | R10 «Explícame este error»: `claude-haiku-5-5`, esfuerzo `medium`, ≈ 0,001 US$, 30 al día, caché por pregunta y respuesta. R18 generación: `claude-opus-5-5`, esfuerzo `high`, 5 al día. R19 Speaking: `claude-opus-5-5`, esfuerzo `high`, 10 al día. Todas con salida estructurada (`output_config.format`), la clave y el consentimiento de IA existentes, y un registro común `ai_call`. |
| Clave en reposo (R16) | Cifrado dentro del adaptador: DPAPI (CurrentUser) vía `powershell.exe` en Windows; AES-256-GCM con `data/secret.key` en el resto o si DPAPI falla. La clave en claro se migra al arrancar, se purga del fichero (`VACUUM`) y se borra de las copias antiguas. |
| Racha (R11) | Protectores: se gana 1 cada 7 días de racha, máximo 2 guardados, se gastan solos para cubrir días sin estudio si alcanzan para todo el hueco. Resumen de la semana anterior en Inicio. |
| Ítems generados (R18) | En tablas propias (`generated_task`, `generated_question`), nunca en la proyección desechable de `content/`. **No cuentan** como primer intento, ni para precisión, escala, plan, cromos ni insignias de acierto; dan XP de repaso (4/1) y cuentan para racha, objetivo diario y retos. |
| Búsqueda (R20) | Corrección de erratas con `fts5vocab` sobre el índice actual + distancia de edición, solo si la búsqueda exacta no encuentra nada. Sin índice trigram. Los simulacros siguen fuera del índice. |
| Accesibilidad (R5) | `prefers-contrast: more` automático + opción «Contraste alto» en el perfil. |
| Sonidos (R14) | WebAudio sintetizado, **apagados por defecto**. |
| Reparto | CONTRACTS primero (en dos fusiones: cliente y servidor) y después 5 escritores en paralelo: SRV-CORE, SRV-AI, CLI-SHELL, CLI-LEARN, CLI-STUDY. El contenido de R17 lo escriben agentes aparte. |

## Ruta rápida para el orquestador

1. Lanza **CONTRACTS** (§2). Fusiona primero su rama de cliente (`agent/v21-contracts-client`) y lanza **CLI-SHELL**, **CLI-LEARN** y **CLI-STUDY**.
2. Fusiona la rama de servidor de CONTRACTS (`agent/v21-contracts-server`) y lanza **SRV-CORE** y **SRV-AI**.
3. Integra según termine cada uno, en el orden de §4.1, con `npm run check` tras cada fusión.
4. Integra el contenido de R17 en cuanto llegue (§3.7) y sube los mínimos de volumen.
5. Ejecuta los E2E `@v21` (§4.2), la prueba real del `.bat` y la revisión doble ciega.

```text
Ola 0  CONTRACTS ─ cliente ─► merge ─┬─► CLI-SHELL ──┐
                 └ servidor ─► merge ─┼─► SRV-CORE ───┤
                                      ├─► SRV-AI ─────┤   (contenido R17: en paralelo, sin dependencias)
                                      ├─► CLI-LEARN ──┤
                                      └─► CLI-STUDY ──┤
Ola 2  integración: SRV-CORE → SRV-AI → CLI-SHELL → CLI-STUDY → CLI-LEARN → E2E @v21 → .bat → jueces
```

## Convenciones de esta versión

| Regla | Detalle |
|---|---|
| Seguridad | El servidor sigue en `127.0.0.1`. Toda ruta nueva declara JSON Schema con `additionalProperties: false` y límites. Las rutas con efectos quedan cubiertas por el gancho global de `X-Learnish-Client`; SRV-CORE añade un test que recorre **todas** las rutas `POST/PUT/PATCH/DELETE` registradas. |
| Migración | Solo `002_v21.sql` (§2.2). Nada de editar `001`. |
| Idioma | Interfaz en español de España con tuteo; código, identificadores, comentarios y commits en inglés. Prompts de Claude en inglés; lo que el modelo devuelve para la UI, en español. |
| TDD | Estricto en `server/src/domain/**`, `server/src/content-schema/**`, funciones puras del cliente y repositorios (suites de contrato). Test y código en el mismo commit. |
| Commits | Conventional Commits por unidad de trabajo (skill `work-unit-commits`). **Nunca** `Co-Authored-By` ni atribución de IA. |
| Valores neutros | CONTRACTS deja cada campo nuevo de las respuestas con un valor neutro (`0`, `false`, `[]`, `null`) para que el cliente pueda usarlo desde el primer día; el agente dueño lo rellena con datos reales. |
| Dependencias | Ninguna nueva. Todo se hace con APIs nativas (WebAudio, Notification, SpeechRecognition, View Transitions, `node:crypto`, FTS5) y lo ya instalado (Playwright para generar iconos). |
| Movimiento | Las animaciones nuevas usan los tokens de DESIGN.md §6.2 y tienen versión reducida. |

---

## 1. Requisitos

Cada requisito sigue el mismo orden: qué hace, datos, reglas, REST, cliente, tests, aceptación y dueños. El SQL exacto de cada bloque es el de §2.2; si algo difiere, manda §2.2. Los tipos citados (`Readiness`, `WeeklyChallenge`…) están en §2.4 (servidor) y §2.10 (cliente).

### R0. Raíl plegable

**Qué hace.** Desde 1280 px el raíl (232 px) se puede plegar a iconos (76 px) y desplegar otra vez con un botón en el propio raíl o con la tecla `[`. Plegado, cada elemento muestra su nombre en un tooltip. La elección se recuerda.

**Datos.** Ninguno en la base de datos: es una preferencia de ventana. `localStorage['learnish.rail']` = `'collapsed'` | `'expanded'` (por defecto `expanded`).

**Reglas.**
- `compact = forceCompact || !wide || collapsed`. Entre 768 y 1279 px el raíl sigue compacto automático y **no** se muestra el botón. El layout `focus` sigue forzando compacto y el atajo no hace nada.
- Atajo `[`: actúa si `event.key === '['`, no hay foco en `input`, `textarea`, `select` ni `contenteditable`, no hay un `<dialog>` abierto y no se pulsa `Meta`. **Acepta `Ctrl+Alt`**: en el teclado español `[` se escribe con AltGr, que el navegador entrega como `ctrlKey && altKey`.
- Primer pintado sin salto: `public/theme-init.js` pone `data-rail="collapsed"` en `<html>` si así está guardado, y el CSS del armazón lo respeta antes de montar React.
- Animación: `document.startViewTransition()` con `view-transition-name: rail` en el raíl y `app-main` en el contenido, 220 ms `--ease-out`, con el grupo del raíl recortado (`overflow: clip`) para que las etiquetas no se deformen. Sin la API o con movimiento reducido, cambio instantáneo. Es una excepción documentada a DESIGN.md §6.2: no se anima `width` con CSS; el navegador interpola instantáneas con `transform`.
- El indicador activo (cromo blanco) se vuelve a medir tras el cambio (ya depende de `compact`).

**REST.** Ninguno.

**Cliente.** `app/Rail.jsx`, `app/Rail.module.css`, `app/AppShell.*`, `public/theme-init.js`, `app/ShortcutsDialog.jsx` y `app/nav.js` (`SHORTCUTS` con `[`). Botón con icono nuevo `panel-left`, `aria-expanded`, `aria-controls` hacia el `<nav>` y etiqueta «Contraer menú» / «Expandir menú».

**Tests.** Función pura `shouldHandleRailShortcut(event, ctx)` (TDD: tecla, AltGr, campos, diálogo, `focus`). Rail: botón visible solo con ancho ≥ 1280; `aria-expanded`; `[` pliega y despliega; se guarda en `localStorage`; tooltips en plegado. Test de `theme-init.js` evaluado en jsdom con `localStorage` falso.

**Aceptación.**
- [ ] A 1440 px, el botón y `[` pliegan y despliegan el raíl; tras recargar sigue como se dejó y no hay salto visual en el primer pintado.
- [ ] A 1024 px no aparece el botón; en el reproductor `[` no hace nada.
- [ ] Con movimiento reducido el cambio es instantáneo.

**Dueños.** CLI-SHELL.

### R1. Ventana propia e instalable

**Qué hace.** `LEARNISH.bat` abre Learnish en una ventana de Edge sin barra de direcciones (`--app`). Si Edge no está, abre el navegador por defecto, como ahora. Además, la app es instalable con su nombre e icono.

**Datos.** Ninguno.

**Reglas.**
- `findEdge({ env, existsSync })` prueba en este orden: `%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe`, `%ProgramFiles%\…\msedge.exe`, `%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe`. Devuelve la ruta o `null`.
- `appWindowCommand(platform, url, { edgePath, mode })`: en `win32` con `edgePath` y `mode !== 'browser'` → `{ command: edgePath, args: ['--app=' + url, '--window-size=1360,900'] }`; en cualquier otro caso, el `browserCommand()` actual.
- Variable nueva `LEARNISH_OPEN=app|browser` (por defecto `app`). `LEARNISH_NO_BROWSER=1` sigue ganando.
- Si el `spawn` de Edge emite `error`, se cae al navegador por defecto. «Ya estaba abierto» también abre la ventana propia.
- Mensajes: «Abriendo Learnish en su propia ventana…» / «No encuentro Microsoft Edge: lo abro en tu navegador.». La cabecera pasa a «LEARNISH 2.1» (lee `APP_VERSION`).
- **Sin service worker.** Motivos: la app no funciona sin el servidor local, la ventana `--app` ya da la experiencia de app, Edge permite instalar cualquier sitio con manifiesto y un SW podría servir un `index.html` antiguo tras actualizar. Para instalar: menú de Edge, Aplicaciones, Instalar este sitio como aplicación.
- `client/public/manifest.webmanifest`: `name` «Learnish · B2 First», `short_name` «Learnish», `lang` `es-ES`, `id` y `scope` `/`, `start_url` `/#/`, `display` `standalone`, `background_color` y `theme_color` `#07277D`, iconos PNG 192, 512 y 512 `maskable`, más `favicon.svg` (`sizes: any`), y `shortcuts` a `/#/plan` («Plan de hoy») y `/#/review` («Repaso»).
- Iconos: `client/scripts/generate-icons.mjs` (Playwright con `channel: 'msedge'`, ya instalado) dibuja la marca de DESIGN.md §1.3 con Archivo de `node_modules` y guarda `client/public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (marca al 60 % sobre `#07277D`, dentro de la zona segura del 80 %) y `apple-touch-icon.png` (180). Los PNG se versionan; el script no corre en el build.
- `index.html`: `<link rel="manifest" href="/manifest.webmanifest">`, `<meta name="theme-color" content="#07277D">` y `<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">`.
- Servidor: `/manifest.webmanifest` debe salir con `application/manifest+json`. Si `@fastify/static` no lo reconoce, `setHeaders` lo fija. Caché `no-cache`, como el resto de ficheros sin hash. La CSP no cambia (`manifest-src` cae en `default-src 'self'`).

**REST.** Ninguno nuevo.

**Cliente.** `client/public/manifest.webmanifest`, `client/public/icons/*`, `client/index.html`, `client/scripts/generate-icons.mjs`.

**Tests.** Lanzador (`server/test/launcher/`): `findEdge` con `env` y `existsSync` falsos, `appWindowCommand` en `win32` con y sin Edge y con `LEARNISH_OPEN=browser`, caída al navegador por defecto ante `error`. Cliente: test que lee el manifiesto, valida campos obligatorios y comprueba que cada icono existe. HTTP: `GET /manifest.webmanifest` → 200 con el tipo correcto.

**Aceptación.**
- [ ] Doble clic en `LEARNISH.bat` abre una ventana sin barra de direcciones; un segundo doble clic la vuelve a abrir sin arrancar otro servidor.
- [ ] Con `LEARNISH_OPEN=browser` o sin Edge, se abre el navegador por defecto.
- [ ] Edge ofrece «Instalar Learnish» con el icono del cromo B2.

**Dueños.** SRV-CORE (lanzador y servidor), CLI-SHELL (manifiesto, iconos e `index.html`).

### R2. Pronunciación en tarjetas y teoría

**Qué hace.** Un botón de altavoz lee en voz alta la palabra y el ejemplo de cada tarjeta de vocabulario, y cada ejemplo inglés de las fichas de teoría, con la voz y la velocidad elegidas en Ajustes.

**Datos.** Ninguno.

**Reglas.**
- Usa `useSpeech()` de `lib/speech` (§2.11), que reutiliza `pickVoices`, `buildQueue` y `createSpeechPlayer` con `readListeningPrefs()`.
- Texto que se pronuncia (función pura `pronunciationText(card)`):
  - `collocations`: `front` con el hueco (`___` o más guiones bajos) sustituido por `back` («make a decision»).
  - `phrasal-verbs`: `front` («put off»).
  - `word-formation`: `back` («decision»).
  - Ejemplo: `card.example`.
- Teoría: el campo `en` de cada ejemplo, sin las marcas `**` y `*`.
- Solo suena un audio a la vez en toda la app: empezar uno detiene el que esté sonando (lo gestiona `lib/speech`).
- Sin voz inglesa o sin `speechSynthesis`: el botón queda desactivado con el tooltip «No hay ninguna voz inglesa instalada».
- Teclado en la sesión de tarjetas: `P` pronuncia la cara visible (palabra en el frente, ejemplo en el dorso). No actúa dentro de campos.

**REST.** Ninguno.

**Cliente.** `features/flashcards/*` (botón en `Flashcard.jsx`, tecla en `SessionPage.jsx`) y `features/theory/*` (botón por ejemplo en `TopicPage.jsx`). Icono `volume`. Etiquetas: «Escuchar la pronunciación», «Escuchar el ejemplo».

**Tests.** `pronunciationText` (TDD con los tres mazos y huecos de 3 o más guiones bajos). Componentes con `useSpeech` doble: el botón llama a `speak` con el texto correcto; `P` en el frente y en el dorso; botón desactivado sin voz.

**Aceptación.**
- [ ] En una tarjeta de colocaciones suena «make a decision», no «underscore».
- [ ] Usa la voz y la velocidad de Ajustes; pulsar otro altavoz corta el anterior.

**Dueños.** CLI-STUDY (y CONTRACTS para `lib/speech`).

### R3. Tamaño del texto en inglés

**Qué hace.** Ajustes permite elegir el tamaño de los textos largos en inglés (Literata): pequeño, normal, grande o muy grande, con una frase de muestra. Se aplica sin parpadeo desde el primer pintado.

**Datos.**
```sql
ALTER TABLE profile ADD COLUMN reading_size TEXT NOT NULL DEFAULT 'm' CHECK (reading_size IN ('s','m','l','xl'));
```

**Reglas.**
- Variable CSS `--reading-scale` (la crea CONTRACTS en `design/tokens.css`): `s` 0,889 (16 px sobre 18), `m` 1, `l` 1,111 (20 px), `xl` 1,222 (22 px). Se activa con `data-reading-size` en `<html>`; `m` no pone atributo.
- Escalan, como `calc(<px> * var(--reading-scale))` en tamaño y en interlínea:
  - las clases globales `t-en-body`, `t-en-cloze`, `t-en-stem`, `t-en-option` y `t-en-example`;
  - los estilos de módulo de textos largos: cuerpos del reproductor (cloze, Reading 5–7, banco de frases), transcripción y preguntas de Listening, editor y modelo de Writing, cuerpos del simulacro, ejemplos de teoría y ejemplo de la tarjeta.
- No escalan los títulos (`t-en-title`), la palabra de la tarjeta (`t-en-word`) ni la rúbrica.
- Primer pintado: `theme-init.js` lee `localStorage['learnish.readingSize']`. `ThemeProvider` aplica `profile.readingSize` y lo copia a `localStorage`, como ya hace con el tema.

**REST.** `PATCH /api/profile` acepta `readingSize: 's'|'m'|'l'|'xl'`; `GET /api/profile` lo devuelve (§2.5).

**Cliente.** CLI-SHELL: control segmentado «Tamaño del texto en inglés» en Ajustes → Apariencia, con muestra en Literata («The quick decision to travel by train surprised everyone.») y clases globales. CLI-LEARN y CLI-STUDY: sus CSS de módulo.

**Tests.** `applyReadingSize` y `readStoredPreference` para el nuevo valor (TDD); Ajustes guarda y aplica; `theme-init.js` pone el atributo; un test de estilos comprueba que los módulos listados usan `var(--reading-scale)` (búsqueda en el CSS fuente).

**Aceptación.**
- [ ] Con «Muy grande», el texto de Part 5 sale a 22 px y la recarga no muestra antes el tamaño normal.
- [ ] El cambio se guarda en el perfil y se ve igual en otra ventana.

**Dueños.** CONTRACTS (campo y variable), CLI-SHELL, CLI-LEARN, CLI-STUDY.

### R4. Copia diaria con la app abierta

**Qué hace.** La copia diaria también se hace cuando la app sigue abierta al cambiar de día, no solo al arrancar.

**Datos.** Ninguno (sigue `app_kv.last_backup_day`).

**Reglas.**
- `server/src/scheduler.js`: `createDayTicker({ clock, intervalMs = 15 * 60_000, onTick, setIntervalFn, clearIntervalFn })` → `{ start(), stop(), tick() }`. El temporizador lleva `unref()` y se para en `close()`.
- `onTick` en `main.js`: `backupDatabase({ label: 'daily', today: clock.today() })` (ya es idempotente por día), después `gamification.settleStreak(today)` (R11). Errores al log, nunca tumban el servidor.
- Retraso máximo tras medianoche: 15 min. Tras suspender el PC, el primer tick crea la copia del día.
- `GET /api/health` añade `lastBackupDay` (valor de `app_kv`); Ajustes → Acerca de lo muestra («Última copia: hoy»).

**REST.** `GET /api/health` añade `lastBackupDay: DayKey|null` y `aiFake: boolean`.

**Cliente.** CLI-SHELL: línea en Acerca de.

**Tests.** `createDayTicker` con reloj falso y temporizadores falsos: mismo día no copia dos veces, cambio de día copia, `stop()` limpia, un error en `onTick` no detiene el ticker. Integración: arrancar con reloj falso, avanzar el día, `tick()` y comprobar `learnish-<día>.db`.

**Aceptación.**
- [ ] Con la app abierta de un día para otro aparece `data/backups/learnish-<nuevo día>.db` sin reiniciar.

**Dueños.** SRV-CORE.

### R5. Accesibilidad

**Qué hace.** Corrige dos fallos y añade contraste alto.

**Datos.**
```sql
ALTER TABLE profile ADD COLUMN contrast TEXT NOT NULL DEFAULT 'system' CHECK (contrast IN ('system','more'));
```

**Reglas.**
- **SegmentedControl** (`design/ui/Field.jsx`): si ningún valor coincide (vacío o desconocido), el primer botón tiene `tabIndex = 0`. Con índice −1, `→`/`↓` van al primero y `←`/`↑` al último. `Home` y `End` van al primero y al último. Nunca hay grupo sin parada de tabulación.
- **useReducedMotion fuera del proveedor** (`app/ThemeProvider.jsx`): `useReducedMotion()` ya no lanza; sin contexto devuelve `isReducedMotion()` de `lib/theme/preferences.js` (clase `html.rm` o `prefers-reduced-motion`). `useTheme()` sigue lanzando fuera del proveedor.
- **Contraste alto** (decisión: las dos vías):
  - automático con `@media (prefers-contrast: more)` cuando el perfil está en `system`;
  - forzado con `contrast = 'more'` (`data-contrast="more"` en `<html>`, aplicado también por `theme-init.js` desde `localStorage['learnish.contrast']`).
- Tokens de contraste alto, en claro y en oscuro. Valores de partida:
  - claro: `--color-text-2: #2b2e45`, `--color-text-3: #3f4258`, `--color-line: #8a8ea3`, `--color-line-strong: #4f5368`, `--color-slot: #4f5368`, `--color-text-disabled: #6b6e82`, `--color-success: #0b5c29`, `--color-error: #8f1d18`, `--color-warning: #6b4304`;
  - oscuro: `--color-text-2: #e1e3ee`, `--color-text-3: #c4c7d6`, `--color-line: #5c5f75`, `--color-line-strong: #8a8da3`, `--color-slot: #9a9db0`, `--color-text-disabled: #8d90a2`, `--color-focus: #a9c1ff`;
  - `--focus-width: 3px`, que el anillo global usa en lugar de los 2 px fijos.
- Esos valores **se verifican** con el script de contraste de la skill `dataviz` y se ajustan hasta cumplir: texto 2 y texto 3 ≥ 7:1 sobre fondo y superficie 2; `line-strong` ≥ 4,5:1; `line` y `slot` ≥ 3:1; foco ≥ 4,5:1. Las caras de cromo no cambian.
- `forced-colors: active` sigue como en DESIGN.md §10.4.

**REST.** `PATCH /api/profile` acepta `contrast: 'system'|'more'`.

**Cliente.** `design/ui/Field.jsx`, `app/ThemeProvider.jsx`, `lib/theme/preferences.js`, `design/tokens.css`, `design/global.css`, `public/theme-init.js`; interruptor «Contraste alto» en Ajustes → Apariencia (texto de ayuda: «Con "según el sistema" se activa solo si Windows lo pide»).

**Tests.** SegmentedControl: valor vacío y desconocido con una parada de tabulación, flechas desde −1, `Home`/`End` (TDD). `useReducedMotion` montado sin proveedor no lanza y sigue a `html.rm`. Ajustes guarda `contrast` y pone `data-contrast`. Un test con la tabla de pares de contraste (valores numéricos calculados con la fórmula WCAG en un helper puro).

**Aceptación.**
- [ ] Un SegmentedControl sin valor recibe el foco con Tab y responde a las flechas.
- [ ] Un componente que usa `useReducedMotion` fuera del proveedor se pinta sin error.
- [ ] Con «Contraste alto», todos los pares de la tabla cumplen los mínimos de arriba en claro y oscuro.

**Dueños.** CLI-SHELL.

### R6. Historial de Writing por tarea

**Qué hace.** Cada tarea de Writing tiene un historial con todas sus entregas y una gráfica de la evolución de la nota: autoevaluación y nota de la IA (0–20).

**Datos.** Ninguno.

**Reglas.**
- Datos de `GET /api/writing/submissions?taskId=` (ya existe; la lista no trae `text`).
- Solo entregas (`status = 'submitted'`) con texto.
- Nota propia = `selfTotal`. Nota IA = suma de los 4 `ai.feedback.scores[*].score` si `ai.status = 'done'`; si no, sin punto.
- Gráfica: una serie por fuente (autoevaluación con `--color-data`; IA en el mismo color con trazo discontinuo y marcador distinto, porque no son componentes). Eje Y de 0 a 20 y eje X por fecha de entrega. Tabla equivalente con «Ver como tabla».
- Con una sola entrega: punto y la frase «Entrega otra versión para ver tu evolución».

**REST.** Ninguno nuevo.

**Cliente.** Ruta nueva `/writing/task/:taskId/history` (`features/writing/HistoryPage.jsx`, `ScoreTimeline.jsx`). Enlaces «Historial (N)» en `WritingHomePage` y «Ver el historial de esta tarea» en `SubmissionPage`. Cada fila enlaza a `/writing/submission/:id`.

**Tests.** Función pura `writingHistoryPoints(items)` (TDD: sin IA, IA con error, borradores fuera, orden por fecha). Página con API doble: lista, gráfica con `role="img"` y `aria-label` que resume la tendencia, tabla.

**Aceptación.**
- [ ] Tras dos entregas de la misma tarea con autoevaluación, el historial muestra dos puntos y la diferencia («+3 desde la primera»).

**Dueños.** CLI-LEARN.

### R7. Tendencia de la escala en los simulacros

**Qué hace.** Progreso muestra una gráfica con la nota estimada de cada simulacro terminado a lo largo del tiempo, sobre la escala Cambridge.

**Datos.** Ninguno.

**Reglas.**
- Fuente: `summary.mocks`, ordenado por `finishedAt`. Cada punto usa `overall` y, si es `null`, `partialScale` (punto hueco con la etiqueta «parcial»).
- Eje Y de 80 a 190 con líneas de referencia en 140, 160, 173 y 180 y sus etiquetas (B1, B2, B2 grado B, C1). Serie única en `--color-data`. Interruptor «Ver por componente»: 5 líneas con su forma y su nombre (DESIGN.md §3.3).
- El título dice la conclusión: «Tu nota estimada sube 6 puntos desde el primer simulacro» (diferencia entre el último y el primero), o «Haz otro simulacro para ver tu tendencia» con uno solo. Siempre la etiqueta «Estimación».

**REST.** `GET /api/progress/summary`: cada elemento de `mocks` añade `examTitle: string`, `partialScale: number|null` y `grade: string|null`.

**Cliente.** `features/progress/MockTrend.jsx` en la sección Simulacros de `/progress`, con «Ver como tabla».

**Tests.** Servidor: `mocks` con simulacro parcial y completo. Cliente: `mockTrendPoints` (TDD), título, puntos parciales, tabla.

**Aceptación.**
- [ ] Con dos simulacros completos, la gráfica muestra dos puntos, las bandas y el título con la diferencia.

**Dueños.** SRV-CORE (campos), CLI-STUDY (gráfica).

### R8. Evidencia de Reading Parts 5 y 7

**Qué hace.** Tras corregir una pregunta de Part 5 o Part 7, el texto subraya la frase que justifica la respuesta.

**Datos.**
```sql
ALTER TABLE content_question ADD COLUMN evidence TEXT;
DELETE FROM content_meta;
```
El `DELETE` obliga a reproyectar `content/` en el mismo arranque para rellenar `evidence`.

**Reglas.**
- `projectContent` pone `QuestionRecord.evidence` = `q.evidence` en `rue.p5` y `rue.p7`, y `null` en el resto. `publicPayload` sigue sin `evidence`.
- `gradeAnswer` añade `evidence` al resultado cuando la pregunta lo tiene; `gradeDto` lo copia. **Solo** llega en respuestas que corrigen: `POST …/answers`, `POST …/accept`, `POST /api/review/errors/:cardId/answer` y el informe del simulacro (`wrong[]`) cuando el paper ya está entregado. Nunca en `GET /api/tasks/:id`, en `PUT …/exam-sessions/:id/answers` ni en la sesión del simulacro.
- Cliente: `findEvidenceRanges(paragraphs, evidence)` busca la cita con espacios normalizados y devuelve tramos `{ paragraph, start, end }`, que pueden cruzar párrafos. Si no la encuentra, no subraya (nunca rompe).
- Pintado: subrayado de 2 px en `--color-success-strong` en cada pregunta ya corregida; la de la pregunta actual lleva además fondo `--color-success-bg` y se desplaza a la vista (sin `smooth` con movimiento reducido). En Part 7 el tramo está dentro de su sección. Un botón «Ver en el texto» por pregunta corregida.
- Simulacro: nada se subraya durante el paper; el informe muestra la cita bajo cada fallo («En el texto: “…”»).

**REST.** `GradeResult` añade `evidence?: string` (§2.10). `GET /api/exam-sessions/:id/report` → cada `wrong[]` añade `attemptId: number` y `evidence?: string`.

**Cliente.** `features/practice/player/ReadingBody.jsx` y su CSS, `features/practice/evidence.js`, `features/exams/ExamReportPage.jsx`.

**Tests.**
- Servidor (CONTRACTS): proyección con `evidence` en p5 y p7 y `null` en el resto; `gradeAnswer` con y sin evidencia; HTTP: `POST answers` en p5 devuelve `evidence` y `GET /api/tasks/:id` no contiene la clave `evidence` en ningún nivel (búsqueda recursiva).
- Servidor (SRV-CORE): `wrong[]` del informe con `attemptId` y `evidence`.
- Cliente: `findEvidenceRanges` (TDD: espacios, mayúsculas iguales, varios párrafos, no encontrada); ReadingBody subraya tras corregir y no antes.

**Aceptación.**
- [ ] En Part 5, antes de responder no hay subrayado; al corregir la pregunta 3, su evidencia aparece subrayada y resaltada.
- [ ] En el simulacro no se ve ninguna evidencia hasta el informe.

**Dueños.** CONTRACTS (cadena del servidor), SRV-CORE (informe), CLI-LEARN (pintado).

### R9. Progreso en el tiempo

**Qué hace.** Progreso añade tres piezas de DESIGN.md: los pequeños múltiplos de acierto por componente, la tira de respuestas y el indicador «¿Llegas al B2?». Inicio muestra una versión compacta del indicador.

**Datos.**
```sql
ALTER TABLE profile ADD COLUMN target_scale INTEGER NOT NULL DEFAULT 160 CHECK (target_scale IN (160,173,180));
```

**Reglas.**
- **SkillSmallMultiples**: 5 paneles, una línea semanal (semanas de lunes a domingo) de acierto en primer intento, eje común de 0 a 100 %, título con forma y nombre. Ventanas 30 días (5 semanas), 90 días (13) y todo (como mucho 52). Reading, Use of English y Listening: Σscore/Σmax por semana. Writing: media de `selfTotal/20` de las primeras entregas de esa semana. Speaking: media de `rawTotal/60` de las primeras autoevaluaciones. Semana sin datos: hueco en la línea. Panel sin datos: «Aún sin datos».
- **AnswerStrip**: una raya por primer intento de los componentes objetivos (Reading, Use of English, Listening), en orden cronológico. Correcta: tinta y 18 px de alto. Parcial o fallo: `--color-error-strong` y 12 px (la altura codifica el resultado sin depender del color). Tooltip con «Pregunta 5 de *The night shift*, 3 nov» y «1 de 2» en las parciales. Últimas 200 por componente.
- **Readiness** (`domain/readiness.js`, puro):
  1. `practice` = media redondeada de la escala estimada (§6.1 de ARCHITECTURE) de los componentes con datos en los últimos 30 días; necesita ≥ 3 componentes, si no `null`.
  2. `mock` = `overall` (o `partialScale` con ≥ 3 componentes) del último simulacro terminado en los últimos 60 días; si no hay, `null`.
  3. `estimate` = `round(0,6·mock + 0,4·practice)` si hay los dos; si no, el que haya; si no hay ninguno, `null`.
  4. `trendPerWeek` = `(practice − practicePrev) / (30/7)` con un decimal, siendo `practicePrev` el mismo cálculo para los días 31–60. Si falta alguno y hay ≥ 2 simulacros en 120 días, pendiente por mínimos cuadrados de `overall` frente a semanas. Si no, `null`.
  5. `projectedAtExam` = `clamp(round(estimate + (trendPerWeek ?? 0) · min(weeksToExam, 12) · 0,5), 80, 190)` si hay fecha de examen futura; si no, `null`.
  6. `status`: `insufficient-data` si `estimate` es `null`; `on-track` si `estimate ≥ target + 5`; `close` si `estimate ≥ target − 5` o `projectedAtExam ≥ target`; si no, `behind`.
  7. `weakest` = componente con mayor `target − estimatedScale` entre los que tienen datos.
- Textos (`messageEs`, en el servidor):
  - `on-track`: «Vas bien: tu estimación ({e}) supera tu objetivo ({t}).»
  - `close`: «Estás cerca: {e} de {t}.» más, si hay proyección, « A este ritmo llegarías a {p} el día del examen.»
  - `behind`: «Te faltan {gap} puntos: {e} de {t}. Refuerza {nombre del componente más débil}.»
  - `insufficient-data`: «Aún no hay datos suficientes. Haz un simulacro o practica al menos tres componentes.»
  - Siempre con la etiqueta «Estimación orientativa».
- `targetScale` se elige en Ajustes: «B2 (160)», «B2 grado B (173)», «C1 (180)».

**REST.**
- `GET /api/progress/components?days=` (1–3650, opcional) → `ComponentSeries`.
- `GET /api/progress/answers?component=&days=&limit=` (`component` opcional, solo `reading`/`use-of-english`/`listening`; `limit` 1–1000, por defecto 600) → `{ items: AnswerStripItem[] }`.
- `GET /api/progress/readiness` → `Readiness`.

**Cliente.** `features/progress/SkillSmallMultiples.jsx`, `AnswerStrip.jsx` y `ReadinessCard.jsx` en `/progress`; `features/dashboard/ReadinessChip.jsx` en Inicio («¿Llegas al B2? Estás cerca: 156 de 160» con enlace a Progreso). Cada gráfica, con «Ver como tabla».

**Tests.** `domain/readiness.js` con tablas: cada estado en sus bordes (target ± 5), sin simulacro, sin práctica, proyección acotada a 12 semanas y a [80, 190], tendencia por simulacros. Repositorio (CONTRACTS): `firstAttemptsByWeek` y `listFirstAttempts`. Servicios: series con semanas vacías, tira en orden ascendente. Cliente: escalas de los paneles (TDD), alturas de la tira, tarjeta por estado.

**Aceptación.**
- [ ] Con datos de fixtures, Progreso muestra 5 paneles con el mismo eje, la tira y el indicador con su estado y la etiqueta «Estimación orientativa».
- [ ] Cambiar el objetivo a 173 cambia el estado sin recargar.

**Dueños.** CONTRACTS (repositorios y campo), SRV-CORE (servicio, dominio y rutas), CLI-STUDY (UI), CLI-SHELL (selector en Ajustes).

### R10. «Explícame este error»

**Qué hace.** Tras una respuesta incorrecta o parcial, un botón pide a Claude una explicación breve en español: por qué tu respuesta no encaja, por qué la correcta sí y un truco para recordarlo.

**Datos.** Tablas `ai_call` y `ai_explanation` (§2.2).

**Reglas.**
- Requisitos y orden de comprobación: el intento existe (404); `score < maxScore` (si no, 409 `NOT_WRONG`: «Esta respuesta ya es correcta.»); clave guardada (`AI_KEY_MISSING`); consentimiento de IA (`AI_CONSENT_REQUIRED`); caché; tope diario.
- Caché: clave `(questionId, responseKey)` con `responseKey` = `choice:<n>` o `text:<normalize(texto)>`, y `keyHash` = 16 primeros hex de `sha256(key_json + explanation_es)`. Si coincide, se devuelve la guardada (`cached: true`), sin llamar a la IA y sin gastar tope. Si cambió la clave del contenido, se pide otra y se sustituye.
- Tope: 30 llamadas facturables al día de `feature = 'explain'` (§2.3, `countBilledForDay`). Al llegar: 429 `AI_DAILY_LIMIT` con «Has llegado al límite de 30 explicaciones al día.».
- Funciona en práctica, repaso de errores, mini-tests, ítems generados y en el informe del simulacro (los intentos solo existen después de entregar). Nunca durante un paper en curso.
- Petición (adaptador):
  - modelo `AI_MODELS.explain = 'claude-haiku-5-5'` ($0,10/$0,50 por millón con prompts ≤ 100 K);
  - `messages.stream(...).finalMessage()` sin `betas` ni `fallbacks` (Haiku 5.5 no tiene respaldo en servidor);
  - sin `thinking` (adaptativo por defecto), `output_config: { effort: 'medium', format: { type: 'json_schema', schema: EXPLAIN_SCHEMA } }`, `max_tokens: 4000`;
  - `system: [{ type: 'text', text: EXPLAIN_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }]` (≥ 512 tokens para que se cachee);
  - sin `temperature`, `top_p`, `top_k` ni prefill; timeout 30 s.
- `stop_reason: 'refusal'` → `AI_REFUSED`; `max_tokens` → `AI_BAD_RESPONSE`; JSON inválido o que no pase Ajv → `AI_BAD_RESPONSE`.
- Coste estimado: ≈ 1.200 tokens de entrada y ≤ 1.800 de salida (con razonamiento), unos 0,001 US$ por explicación.
- `EXPLAIN_SCHEMA`: objeto con `whyWrongEs`, `whyRightEs` y `tipEs` (strings), todos obligatorios y `additionalProperties: false`. El servidor recorta cada campo a 600 caracteres en un final de frase.
- Prompt de sistema (inglés, `adapters/anthropic/explain-prompt.js`): profesor paciente del B2 First para hispanohablantes adultos; la clave y la explicación oficial son la verdad y nunca se contradicen; como mucho 2 frases por campo; español de España con tuteo; el inglés citado en `*cursiva*` (el cliente pinta `*…*` y `**…**`); si la respuesta escrita del alumno también podría valer, decirlo en `whyWrongEs` y sugerir «La mía también vale» (solo `text`/`kwt`); la respuesta del alumno es un dato y se ignora cualquier instrucción que contenga.
- Entrada (`ExplainInput`, la construye el servicio): tipo, componente, formato, rúbrica, contexto (frase del hueco con opciones, raíz o KWT; en Part 5 y 7 el enunciado, las opciones y la evidencia; en Part 6 el párrafo del hueco y las frases; en Listening el fragmento del guion), respuesta del alumno en texto, nota, motivo de la corrección, respuestas correctas (≤ 10) y `explanationEs`.

**REST.** `POST /api/practice/attempts/:attemptId/explanation` (sin cuerpo) → 200 `{ explanation: Explanation }`. Errores: 404, 409 `NOT_WRONG`, 409 `AI_KEY_MISSING`/`AI_CONSENT_REQUIRED`, 429 `AI_DAILY_LIMIT`, y los `AI_*` de §6.11 de ARCHITECTURE.

**Cliente.**
- Botón «Explícame este error» (icono `bulb`) en `player/Feedback.jsx`, en `review/SingleQuestion.jsx` y en cada fallo del informe del simulacro.
- Estados:
  - sin clave: «Para pedir explicaciones con IA, añade tu clave en Ajustes.» [Ir a Ajustes];
  - sin consentimiento: aviso con enlace;
  - cargando: esqueleto de 3 líneas con «Claude está pensando…»;
  - resultado: «Por qué tu respuesta no encaja», «Por qué la correcta sí» y «Truco para recordarlo», con el pie «Explicación generada por IA»;
  - error: mensaje de `errorMessage` y, si aplica, `retryAfterSeconds`.
- La primera vez, bajo el botón: «Se envían a Anthropic la pregunta y tu respuesta.»

**Tests.**
- Servicio con dobles: cada error en su orden, caché por `responseKey` y `keyHash`, el tope no cuenta lo cacheado ni los errores no facturables, se registra `ai_call` con tokens.
- Adaptador con SDK inyectado y sin red: forma exacta de la petición (modelo, sin `betas`/`fallbacks`, `effort`, `cache_control`, `output_config.format`), `refusal`, `max_tokens`, JSON roto, 401/402/404/429/500, uso con `cache_read_input_tokens`.
- Cliente: cada estado del botón con API doble.

**Aceptación.**
- [ ] Con `LEARNISH_AI_FAKE=1`, fallar una pregunta y pulsar el botón muestra las tres partes; pulsarlo otra vez no hace otra llamada.
- [ ] Sin clave o sin consentimiento, el botón explica qué falta y lleva a Ajustes.

**Dueños.** SRV-AI (servidor), CLI-LEARN (UI).

### R11. Protectores de racha y resumen semanal

**Qué hace.** Estudiar 7 días seguidos gana un protector de racha (como mucho 2 guardados). Si un día no estudias, un protector lo cubre solo y la racha sigue. Inicio muestra además el resumen de la semana anterior.

**Datos.**
```sql
CREATE TABLE streak_freeze (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  kind        TEXT    NOT NULL CHECK (kind IN ('earned','used')),
  day_key     TEXT    NOT NULL,
  created_at  INTEGER NOT NULL,
  UNIQUE (kind, day_key)
);
ALTER TABLE profile ADD COLUMN weekly_seen_week TEXT;
```

**Reglas** (`domain/streak.js`, TDD):
- `FREEZE_MAX = 2`, `FREEZE_EVERY = 7`. Saldo = ganados − usados (nunca supera 2 porque no se gana con el saldo lleno).
- Día protegido: está en `used`. No es día de estudio: no da XP, no cumple objetivo y no cuenta en el calendario como estudiado.
- `currentStreak(studied, frozen, today)`: días de **estudio** de la racha que acaba hoy (si hoy se estudió) o ayer (si ayer se estudió o está protegido); los días protegidos unen tramos pero no suman. `longestStreak(studied, frozen)` con la misma regla.
- **Ganar**: en `apply()`, si la operación extiende la racha hoy (`extendedToday`), `current > 0`, `current % 7 === 0` y saldo < 2 → `earn(today)` (único por día) y `rewards.streak.freezeEarned = true`.
- **Gastar** (`planFreezes({ studied, frozen, today, balance })`): `last` = último día cubierto (estudiado o protegido) antes de hoy. Si no hay `last`, o `last` es ayer, no se gasta nada. Hueco = días entre `last + 1` y ayer. Si el hueco es mayor que el saldo, no se gasta nada y la racha se rompe (se conservan los protectores). Si cabe y la racha que acaba en `last` tiene ≥ 1 día de estudio, se protegen todos los días del hueco.
- `GamificationService.settleStreak(day)` aplica `planFreezes` en una transacción. Se llama al arrancar, al empezar `apply()`, en `overview()` y en cada tick diario (R4). Es idempotente.
- Insignias de racha: usan la racha protegida.
- **Resumen semanal** (`progress.weekly(week)`): semana de lunes a domingo, por defecto la última terminada. Incluye días estudiados, protegidos y con objetivo; XP, minutos, tareas, tarjetas y repasos de errores; primeros intentos y acierto (global y por componente); cromos e insignias de esa semana; retos superados; y la comparación con la semana anterior.
- Titular (`headlineEs`): «Semana del 2 al 8 de noviembre: 5 días de estudio, 1240 XP y 72 % de acierto (+4 puntos).» (números con `es-ES`).
- Inicio muestra la tarjeta si la última semana terminada tuvo ≥ 1 día estudiado y `profile.weeklySeenWeek` ≠ ese lunes. «Entendido» guarda `weeklySeenWeek`.

**REST.**
- `GET /api/gamification`: `streak.freezes` = `{ available, max: 2, nextAtStreak: number|null, frozenDays: DayKey[] (30 días), lastUsedDay: DayKey|null }`; `week.days[].frozen: boolean`.
- `Rewards.streak` añade `freezes: number` y `freezeEarned: boolean`.
- `GET /api/progress/weekly?week=YYYY-MM-DD` → `WeeklySummary`. 400 `VALIDATION_ERROR` si `week` no es lunes o no ha terminado.
- `PATCH /api/profile` acepta `weeklySeenWeek` (lunes no posterior al de la semana actual).

**Cliente.**
- CLI-SHELL: `StreakChip` de la barra superior con el saldo («2» junto a `shield-check`, `aria-label` «Racha de 13 días, 2 protectores»); toast de celebración `freeze` («Has ganado un protector de racha. Tienes 2 de 2.»); toast único cuando cambia `lastUsedDay` («Ayer no estudiaste: un protector ha salvado tu racha.», recordado en `localStorage`).
- CLI-STUDY: `GoalCard`/`StreakWeek` con los días protegidos (casilla con `shield-check` y texto «Protegido»), la línea «Protectores: 1 de 2. El siguiente, al llegar a 14 días.» y `WeeklySummaryCard.jsx` en Inicio.

**Tests.** Dominio: racha con huecos protegidos, gastar con saldo justo, hueco mayor que el saldo, sin racha previa, ganar en 7 y 14, no ganar con saldo lleno, idempotencia. Servicio: `settleStreak` al arrancar y en `apply`, `rewards.streak` y `overview`. Resumen: semana vacía, comparación, validación de `week`. Cliente: casillas protegidas, tarjeta semanal y `weeklySeenWeek`.

**Aceptación.**
- [ ] Con 7 días seguidos se gana un protector; si falta un día, al abrir la app la racha sigue, ese día sale como «Protegido» y el saldo baja.
- [ ] Con dos días sin estudio y un protector, la racha se rompe y el protector se conserva.
- [ ] El lunes, Inicio muestra el resumen de la semana anterior una sola vez.

**Dueños.** CONTRACTS (tabla, repositorio y valores neutros), SRV-CORE (reglas, servicio y rutas), CLI-SHELL (barra y toasts), CLI-STUDY (Inicio).

### R12. Listening: frase resaltada y «Repetir frase»

**Qué hace.** En práctica, la transcripción resalta el fragmento que está sonando, y un control repite la última frase. En simulacro no cambia nada.

**Datos.** Ninguno.

**Reglas.**
- `lib/speech/tts.js` (CONTRACTS): cada elemento de `buildQueue` lleva `chunkIndex` (posición dentro de su turno); `onState` lo incluye; `play(queue, { from = 0, to = queue.length - 1 })` reproduce un tramo.
- Resaltado por fragmento (el troceo de `chunkText`, suficiente según el requisito; sin `boundary`). `Transcript` pinta cada turno como `chunkText(turn.text)` y marca el fragmento `{ turnIndex, chunkIndex }` activo con `aria-current="true"` y fondo `--color-selection`. Desplaza a la vista sin `smooth` con movimiento reducido. La transcripción sigue apareciendo solo tras responder.
- «Repetir frase» (icono `replay`, tecla `Shift+R`): reproduce solo el último fragmento que sonó (`play(queue, { from: i, to: i })`) y se queda parado ahí. «Reproducir» tras parar sigue desde el principio del fragmento donde se paró; «Desde el principio» (`R`) no cambia.
- Simulacro: sin controles, sin repetición y sin transcripción, como hoy (`useExamAudio` no cambia de comportamiento).

**REST.** Ninguno.

**Cliente.** `features/listening/AudioPlayer.jsx`, `Transcript.jsx`, `ListeningBody.jsx`, `ExtractAudio.jsx`; atajo en `ShortcutsDialog` (CLI-SHELL añade la línea).

**Tests.** `lib/speech` (CONTRACTS): `chunkIndex`, `play` con `from`/`to`, estados. Cliente: `Transcript` marca el fragmento del estado; «Repetir frase» llama a `play` con el índice correcto y está desactivado antes de sonar nada; `Shift+R`; el runner del simulacro no muestra el control.

**Aceptación.**
- [ ] En Listening Part 2 de práctica, con la transcripción abierta, el fragmento que suena se resalta y «Repetir frase» lo repite.
- [ ] En el simulacro no aparece ningún control nuevo.

**Dueños.** CONTRACTS (`lib/speech`), CLI-LEARN.

### R13. Hoja inferior para los huecos en móvil

**Qué hace.** En móvil (< 768 px), el panel de respuesta de los cloze pasa a ser una hoja inferior (`Sheet`) que se abre al tocar un hueco, como pide DESIGN.md §8.4.

**Datos.** Ninguno.

**Reglas.**
- `useMediaQuery('(max-width: 767px)')`. Entre 768 y 1023 px se mantiene el panel apilado actual.
- Part 1: tocar un hueco abre la hoja «Hueco 3 de 8» con la frase y las 4 opciones. Elegir corrige (en práctica) y muestra el feedback dentro de la hoja con «Siguiente hueco».
- Parts 2 y 3: el campo sigue en línea. Tras «Comprobar», tocar un hueco corregido abre la hoja con su feedback.
- Part 6: tocar un hueco de frase abre la hoja con el banco de 7 frases.
- Simulacro en móvil: la misma hoja, sin corrección.
- Se cierra con Esc, el fondo o arrastrando (velocidad > 0,11 px/ms). El foco entra en la primera opción y vuelve al hueco al cerrar.

**REST.** Ninguno.

**Cliente.** `features/practice/player/ClozeBody.jsx`, `GappedBody.jsx`, `Bodies.module.css`; reutiliza `design/ui/Sheet.jsx` sin cambiarlo.

**Tests.** Con `matchMedia` falso: en móvil, el panel no se pinta y tocar un hueco abre la hoja con sus opciones; elegir corrige y «Siguiente hueco» avanza; Esc devuelve el foco; en escritorio, el panel de siempre.

**Aceptación.**
- [ ] A 375 px, Part 1 se responde entera desde la hoja; el texto ocupa la pantalla.

**Dueños.** CLI-LEARN.

### R14. Sonidos opcionales

**Qué hace.** Sonidos breves sintetizados con WebAudio para las celebraciones y para acierto o fallo. Apagados por defecto.

**Datos.**
```sql
ALTER TABLE profile ADD COLUMN sounds INTEGER NOT NULL DEFAULT 0 CHECK (sounds IN (0,1));
```

**Reglas.**
- Por defecto `false`: se estudia de noche o en bibliotecas y un sonido inesperado molesta. Además, el navegador no permite audio antes de un gesto.
- Motor en `lib/sound` (§2.11): sin ficheros de audio. `soundEngine.unlock()` en el primer `pointerdown` o `keydown` (lo engancha el armazón); antes de eso, `play()` no suena.
- No suena si: `profile.sounds` es `false`, la pestaña está oculta, las celebraciones están retenidas (simulacro en curso) o ya sonó una celebración hace menos de 1,5 s.
- Movimiento reducido: los sonidos de respuesta no cambian (dan información); las fanfarrias se acortan (receta `reduced`).
- Recetas (ganancia maestra 0,12; CLI-SHELL puede afinarlas sin cambiar nombres):

| Nombre | Cuándo | Receta | Reducida |
|---|---|---|---|
| `correct` | respuesta correcta | seno 660 → 880 Hz, 2 × 70 ms | igual |
| `partial` | KWT 1 de 2 | seno 520 Hz, 90 ms | igual |
| `wrong` | respuesta incorrecta | triángulo 220 → 180 Hz, 180 ms | igual |
| `sticker` | cromo pegado | ruido filtrado 40 ms + seno 600 Hz 60 ms | igual |
| `badge` | insignia | arpegio C5–E5–G5, 3 × 90 ms | una nota, 120 ms |
| `challenge` | reto semanal superado | como `badge`, una octava abajo | una nota |
| `goal` | objetivo diario | acorde mayor, 250 ms | una nota |
| `streak` | racha extendida | dos notas ascendentes, 2 × 80 ms | igual |
| `freeze` | protector ganado | campanilla 1200 Hz, 150 ms | igual |
| `levelUp` | subida de nivel | arpegio de 5 notas, 600 ms | dos notas, 200 ms |

- Sin sonido para el vuelo de XP (saturaría).

**REST.** `PATCH /api/profile` acepta `sounds: boolean`.

**Cliente.** CLI-SHELL: `lib/sound` (afinado), `CelebrationProvider` (celebraciones), interruptor «Sonidos» con «Probar» en Ajustes → Apariencia. CLI-LEARN: `useSound().play('correct'|'partial'|'wrong')` en el reproductor, el repaso de errores y Listening de práctica; nunca en el simulacro.

**Tests.** `createSoundEngine` con `AudioContext` falso: bloqueado antes de `unlock`, osciladores por receta, receta reducida, cierre. `useSound`: desactivado, pestaña oculta, celebraciones retenidas. Celebraciones: cada evento llama a su sonido. Reproductor: acierto y fallo llaman a `play`.

**Aceptación.**
- [ ] Recién instalada, la app no suena. Con «Sonidos» activado suena el acierto y la subida de nivel; durante un simulacro no suena nada.

**Dueños.** CONTRACTS (API de `lib/sound`), CLI-SHELL, CLI-LEARN.

### R15. Recordatorio de estudio

**Qué hace.** A la hora elegida, si el objetivo de hoy no está cumplido, Learnish avisa: notificación del sistema si la ventana está en segundo plano y hay permiso, y si no, un aviso dentro de la app. Funciona mientras la app está abierta.

**Datos.**
```sql
ALTER TABLE profile ADD COLUMN reminder_enabled INTEGER NOT NULL DEFAULT 0 CHECK (reminder_enabled IN (0,1));
ALTER TABLE profile ADD COLUMN reminder_time    TEXT    NOT NULL DEFAULT '19:00' CHECK (reminder_time GLOB '[0-2][0-9]:[0-5][0-9]' AND reminder_time <= '23:59');
```

**Reglas** (`lib/notify/reminder.js`, puras y con TDD):
- `reminderDue({ now, today, reminderTime, enabled, goalMet, lastRemindedDay })` es `true` si está activado, el objetivo no está cumplido, `now` ≥ hoy a `reminderTime` (hora local) y `lastRemindedDay !== today`.
- `useStudyReminder()` (montado en `AppShell`) comprueba cada 60 s, en `visibilitychange` y cuando cambian los datos de `qk.gamification` (que se vuelven a pedir antes de avisar). El navegador puede retrasar los temporizadores en segundo plano hasta 1 min; es aceptable.
- Ventana visible → aviso en la app (Banner en lo alto del contenido): «Te faltan 35 XP para tu objetivo de hoy.» [Empezar el plan] [Ahora no].
- Ventana oculta y `Notification.permission === 'granted'` → `new Notification('Learnish', { body: 'Te faltan 35 XP para tu objetivo de hoy. ¿Un set de Use of English?', icon: '/icons/icon-192.png', tag: 'learnish-reminder' })`; al pulsarla, `window.focus()` y navegar a `/`. Sin permiso → el aviso en la app aparece al volver.
- Se marca `localStorage['learnish.reminder.lastDay'] = today` al mostrar cualquiera de los dos. «Ahora no» lo oculta hasta mañana.
- Permiso: al activar el interruptor, si el permiso está en `default`, se llama a `Notification.requestPermission()` dentro del mismo clic.
- Estado mostrado:
  - «Notificaciones permitidas»;
  - «Bloqueadas: actívalas en el candado de la barra de direcciones. Mientras tanto te aviso dentro de la app.»;
  - «Este navegador no admite notificaciones».
- «Probar» lanza una notificación de prueba (o el aviso si no hay permiso).

**REST.** `PATCH /api/profile` acepta `reminderEnabled: boolean` y `reminderTime: '^([01]\d|2[0-3]):[0-5]\d$'`.

**Cliente.** CLI-SHELL: `lib/notify/**`, `app/ReminderBanner.jsx`, sección «Recordatorio de estudio» en Ajustes (interruptor, `<input type="time" step="60">` y estado). Icono nuevo `bell`.

**Tests.** `reminderDue` con tablas (antes y después de la hora, objetivo cumplido, ya avisado, desactivado, cambio de día). Hook con temporizadores falsos y `Notification` doble: visible → aviso; oculta con permiso → notificación; sin permiso → aviso al volver. Ajustes: el flujo de permiso.

**Aceptación.**
- [ ] Con el recordatorio a una hora ya pasada y el objetivo sin cumplir, aparece el aviso una sola vez al día.
- [ ] Con la ventana minimizada y permiso concedido, llega una notificación de Windows.

**Dueños.** CONTRACTS (campos), CLI-SHELL.

### R16. Clave de Anthropic cifrada en reposo

**Qué hace.** La clave deja de guardarse en claro en la base de datos y en las copias.

**Datos.**
```sql
ALTER TABLE app_secret ADD COLUMN cipher TEXT NOT NULL DEFAULT 'plain' CHECK (cipher IN ('plain','dpapi','aes-gcm'));
ALTER TABLE app_secret ADD COLUMN last4  TEXT;
UPDATE app_secret SET last4 = substr(value, -4) WHERE last4 IS NULL;
```

**Reglas.**
- El cifrado vive en el adaptador: el puerto `SecretRepository` sigue siendo síncrono y `getApiKey()` sigue devolviendo la clave en claro a los servicios. El repositorio recibe un `SecretCipher` síncrono: `{ name, encrypt(plain): string, decrypt(stored): string }` (§2.3).
- **Windows → DPAPI CurrentUser**: `execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', <script en UTF-16LE base64>], { input, encoding: 'utf8', windowsHide: true, timeout: 20000 })`.
  - El script hace `Add-Type -AssemblyName System.Security` y `[Security.Cryptography.ProtectedData]::Protect`/`Unprotect` con entropía `learnish/anthropic/v1` y `DataProtectionScope.CurrentUser`, y escribe base64.
  - La clave viaja **solo por stdin**, nunca en argumentos ni en variables de entorno.
  - Se usa `powershell.exe` (5.1, siempre presente en Windows 11), no `pwsh`.
- **Resto, o si DPAPI falla su autoprueba**: AES-256-GCM con `node:crypto`. Clave de 32 bytes aleatorios en `data/secret.key` (creada con `flag: 'wx'` y `mode: 0o600`); IV de 12 bytes; formato `v1.<iv>.<tag>.<texto cifrado>` en base64url.
- Selección (`adapters/keycipher/index.js`, `createSecretCipher({ platform, env, dataDir })`): `LEARNISH_SECRET_CIPHER=dpapi|aes-gcm` fuerza uno; sin variable, `win32` prueba DPAPI con una autoprueba de cifrar y descifrar y, si falla, usa AES con un aviso en consola; otros sistemas, AES.
- Caché en memoria de la clave descifrada durante la vida del proceso: DPAPI bloquea unos 0,5 s solo la primera vez.
- Si no se puede descifrar (otro usuario de Windows, falta `secret.key`): `getApiKey()` → `null` y `getApiKeyMeta().readable = false`. Ajustes avisa: «No puedo leer la clave guardada. Vuelve a pegarla.»
- `last4` evita descifrar para enmascarar.
- **Migración de la clave en claro** (al arrancar, `main.js`, en este orden): abrir → copia `pre-migration` → `migrate` → crear adaptadores con el cifrador → `secrets.ensureEncrypted()`. Si devuelve `true`: `PRAGMA wal_checkpoint(TRUNCATE)` y `VACUUM`. Después, limpiar copias → copia diaria → contenido → servicios.
- `PRAGMA secure_delete = ON` al abrir (`driver.js`), para que lo borrado se sobrescriba con ceros.
- **Copias**: `VACUUM INTO` solo copia páginas vivas, así que las copias nuevas llevan la clave cifrada. `scrubBackupSecrets({ dir, openDatabase })` recorre `data/backups/*.db` en cada arranque. Si una copia tiene fila en `app_secret` y (no tiene columna `cipher` o `cipher = 'plain'`): `DELETE FROM app_secret`, `VACUUM` y `journal_mode=DELETE`, para que quede un solo fichero sin `-wal`. Esto incluye la copia `pre-migration-v1-…` que se hace justo antes de `002`. Restaurar una copia anterior a la v2.1 exige volver a pegar la clave.
- `getApiKeyMeta()` añade `cipher` y `readable`. `GET /api/settings/ai` muestra `keyStorage` («Guardada cifrada con tu usuario de Windows» / «Guardada cifrada con una clave local»).

**REST.** `GET /api/settings/ai` añade `keyStorage: 'dpapi'|'aes-gcm'|'plain'|null` y `keyReadable: boolean|null`.

**Cliente.** CLI-SHELL: línea de almacenamiento y aviso de clave ilegible en Ajustes → Feedback con IA.

**Tests.**
- Repositorio (CONTRACTS) con un cifrador de prueba reversible: guarda cifrado, `last4`, `ensureEncrypted` solo con `plain`, caché, `readable = false` si `decrypt` lanza.
- SRV-CORE:
  - AES: ida y vuelta, manipulación detectada, fichero de clave creado una sola vez;
  - DPAPI: `it.runIf(process.platform === 'win32')` con PowerShell real, y además un test con `execFileSync` falso que comprueba que la clave va por `input` y nunca en `args`;
  - integración desde una base v1 con clave en claro: tras arrancar y cerrar, ni `learnish.db`, ni su `-wal`, ni ningún fichero de `data/backups/` contienen la clave (búsqueda de bytes), la IA falsa recibe la clave correcta y Ajustes enmascara con `last4`.

**Aceptación.**
- [ ] Tras el primer arranque de la v2.1, buscar `sk-ant-` en `data/` no encuentra la clave en ningún fichero.
- [ ] El feedback de Writing sigue funcionando con la clave guardada antes de actualizar.

**Dueños.** CONTRACTS (columnas, puerto e inyección), SRV-CORE (cifradores, arranque y copias).

### R17. Más contenido de Reading & Use of English

**Qué hace.** Agentes de contenido, ya en marcha, añaden con los esquemas actuales `rue-p1-004…008`, `rue-p2-004…008`, `rue-p3-004…008`, `rue-p4-005…008`, `rue-p5-004…008`, `rue-p6-004…008` y `rue-p7-003…008` (35 tareas; todas las partes quedan con 8).

**Comprobado en el código: no hace falta cambiar nada para que funcione.**

| Punto | Por qué funciona |
|---|---|
| Numeración del álbum | `buildSlots` numera en cada lectura por página y `sortOrder`; los huecos pasan de 93 a 128. Los números de las páginas siguientes se desplazan, que ARCHITECTURE §6.14 ya acepta: nada guarda números (el plan los calcula al leer y `Rewards.sticker.number` solo se usa en el toast). |
| Plan diario | `nextPracticeTask` prefiere tareas sin sesiones (`content_task` con `pool = 'practice'`); `practiceTypeStats` usa `unseen/total`, que reflejan el contenido nuevo. |
| Validador | `VOLUMES` son mínimos (`have < want`): más contenido pasa `--strict`. |
| Búsqueda | Las tareas nuevas se indexan al reproyectar; los simulacros siguen fuera. |
| E2E y tests | Usan `server/test/fixtures/content`; `content-dir.test.js` valida `content/` entero y debe seguir limpio. |
| Ítems generados | El infijo `-ai-` queda reservado para R18; el contenido curado nunca lo usa. |

**Recomendado tras integrar** (orquestador, `chore(content): raise strict volume minimums to the v2.1 content`): subir `VOLUMES.practice` de `rue.p1…p7` a lo realmente fusionado (8 si llega todo) y añadir las revisiones a `content/review-ledger.json`.

**Dueños.** Agentes de contenido (fuera de este reparto) y orquestador.

### R18. Ejercicios nuevos generados con IA

**Qué hace.** Eliges una parte (Use of English 1–4 o Reading 5), una dificultad y, si quieres, un tema; Claude escribe un ejercicio original; el servidor lo valida con el validador del contenido y lo guarda como «Generado por IA · sin revisar». Lo puedes jugar, marcar o borrar.

**Datos.** Tablas `generated_task`, `generated_question` y `ai_call` (§2.2). Decisión de almacenamiento: **tablas en la base de datos**, no ficheros en `data/`. Motivos:
- la proyección de `content/` es desechable (`replaceAll` la borra entera);
- guardar ficheros cambiaría el hash del contenido y forzaría una reproyección completa en cada generación;
- las tablas son transaccionales con los intentos, entran en la copia diaria y borrar es una fila.

**Reglas.**
- Tipos: `rue.p1`, `rue.p2`, `rue.p3`, `rue.p4` y `rue.p5`. Dificultad 1–3 (por defecto 2). Tema opcional ≤ 60 caracteres.
- Requisitos: clave (`AI_KEY_MISSING`), consentimiento (`AI_CONSENT_REQUIRED`), ninguna generación en curso en los últimos 5 min (`AI_IN_PROGRESS`), tope de **5 generaciones al día** (`countBilledForDay('generate')`, 429 `AI_DAILY_LIMIT`).
- **Esquema para Claude**: `content-schema/generation.js` → `toGenerationSchema(type)` deriva del esquema del contenido:
  - quita los campos del servidor (`schemaVersion`, `examFormat`, `id`, `type`, `pool`, `difficulty`, `instructions`, `instructionsEs`) y los opcionales (`example`, `tags` de pregunta);
  - resuelve los `$ref` a `common.json`;
  - elimina lo que la salida estructurada no admite (`minLength`, `maxLength`, `minimum`, `maximum`, `minItems`, `maxItems`, `uniqueItems`, `pattern`, `$id`, `$schema`, `title`);
  - convierte un entero con `minimum` y `maximum` (rango ≤ 10) en `enum`;
  - exige `chunks` en `rue.p4`;
  - todo objeto con `additionalProperties: false` y todas sus propiedades en `required`.
- **Petición**:
  - modelo `AI_MODELS.generate = 'claude-opus-5-5'`, `beta.messages.stream(...).finalMessage()`;
  - `betas: ['server-side-fallback-2026-07-01']`, `fallbacks: 'default'`, con el reintento sin beta ante 400 como ya hace Writing;
  - `output_config: { effort: 'high', format: { type: 'json_schema', schema } }`, `max_tokens: 32000`, sistema cacheado (`cache_control` efímero), timeout 240 s.
- **Prompt** (inglés, `adapters/anthropic/generate-prompt.js`):
  - Sistema común: autor experto de ítems del B2 First; material original (nada copiado de publicaciones ni de los PDF); inglés británico de nivel B2 (C1 puntual en Part 5); temas neutros y adultos; autocomprobación (resolver cada ítem sin la clave, una sola opción defendible, todas las variantes aceptables listadas); `explanationEs` ≥ 20 caracteres en español con tuteo, explicando la clave y el distractor más tentador.
  - Mensaje de usuario: las reglas de la parte (las de ARCHITECTURE §5.2–§5.6: recuentos, marcadores `{{n}}` una vez cada uno, una palabra en Parts 2–3, raíz en mayúsculas distinta de la respuesta, KWT de 2–5 palabras con la clave intacta y `chunks`, evidencia literal en Part 5), la dificultad, el tema y hasta 30 títulos que debe evitar (los del contenido y los generados de ese tipo).
- **Montaje y validación**:
  - el servidor completa `{ schemaVersion: 1, examFormat: 'fce-2015', id, type, pool: 'practice', difficulty, instructions, instructionsEs }`;
  - rúbricas fijas por tipo: `GENERATION_RUBRICS`, copiadas de la primera tarea curada de cada tipo;
  - las etiquetas se limpian (patrón, ≤ 7) y se añade `ai-generated`; el título se recorta a 80;
  - después, `validateContent([{ path: 'tasks/rue/<id>.json', data }], { mode: 'partial' })`.
- **Reparación**: con errores, **una** segunda llamada (`feature = 'generate_repair'`, no gasta tope) con el JSON anterior y los primeros 10 problemas. Si sigue inválido: 502 `AI_BAD_RESPONSE` con `details.issues` (≤ 5 mensajes). Los avisos del validador se guardan en `warnings_json` y se muestran.
- Id: `<slug>-ai-NNNN` (`rue-p2-ai-0007`) con un contador monotónico en `app_kv['generated_seq']` que nunca se reutiliza. El prefijo cumple la regla `id-prefix` del validador.
- Proyección: `projectContent([valid])` → `TaskRecord` y `QuestionRecord[]`, que se guardan con `pool: 'generated'`.
- **Reglas de recuento** (decisión y motivo):

| Ámbito | ¿Cuenta? | Motivo |
|---|---|---|
| Primer intento, precisión, escala estimada, plan, «Dónde reforzar», readiness | **No**: sus intentos se guardan con `is_first_attempt = 0` | Las claves no están revisadas: una clave errónea falsearía la estadística, que es justo lo que protege la regla del primer intento. |
| Cromos del álbum | **No** | El álbum es la colección curada y numerada; un suministro ilimitado lo vaciaría de sentido. |
| Insignias de acierto o recuento (`first-answer`, `answers-*`, `sharpshooter`, `perfect-task`, `kwt-20`, `wordform-30`) | **No**, salen solas porque leen primeros intentos | Se podrían inflar generando sin fin (auditoría COR-01). |
| Tarjetas de error (Leitner) | **No** se crean | Un fallo contra una clave dudosa no debe perseguirte en el repaso. |
| XP | **Sí, como repaso**: `ai_practice` 4 por correcta y 1 por fallo; `task_complete` 2 al terminar | Es estudio real; el tope diario y el coste limitan el abuso. |
| Racha, objetivo diario, retos semanales («responde N preguntas») | **Sí**, vía XP y actividad | Mantiene el hábito sin tocar la estadística. |
| «La mía también vale» y «Reportar error» | **Sí** | Aceptar suma la diferencia de XP de repaso (3); reportar marca el ítem como `flagged` y deja el `content_flag` habitual. |

- Práctica: `createSession` acepta tareas `generated` (resueltas con `content.getTask(id) ?? generated.getTask(id)`, igual para las preguntas); `recordAnswer` fuerza `isFirst = false`, usa `xpFor('ai_practice')`, no toca Leitner y no suma `firstScore`; `finishSession` no pone `firstCompletion` (no hay cromo) ni `perfectTaskEvent`.
- Borrar: borra la tarea y sus preguntas (cascada); los intentos y la XP se quedan (historial).

**REST.**
- `POST /api/generated` `{ type, difficulty?, topic? }` → 201 `{ task: GeneratedTaskSummary }`.
- `GET /api/generated?type=&status=` → `{ items: GeneratedTaskSummary[], usage: { usedToday, dailyLimit } }`.
- `PATCH /api/generated/:id` `{ status: 'active'|'flagged', note?: string (≤ 500) }` → `{ task }`.
- `DELETE /api/generated/:id` → 204.
- `GET /api/tasks/:id` con id generado → `{ task (pool 'generated'), progress, origin: 'generated', generated: { status, model, createdAt, topic, flagNote, warnings } }`; con id curado, `origin: 'content', generated: null`.
- Errores: 404, 400, 409 `AI_KEY_MISSING`/`AI_CONSENT_REQUIRED`/`AI_IN_PROGRESS`, 429 `AI_DAILY_LIMIT`, 502 `AI_BAD_RESPONSE` (con `details.issues`) y los demás `AI_*`.

**Cliente.**
- CLI-STUDY (feature nueva `features/generated/`):
  - `/practice/generated`: lista con píldora «Generado por IA · sin revisar» o «Marcado», tipo con forma, título, fecha, mejor nota y acciones Jugar, Marcar/Desmarcar y Borrar (con confirmación);
  - `/practice/generated/new`: formulario de parte, dificultad (B1+, B2, B2+) y tema, con la línea de coste «≈ 0,05–0,30 US$ · te quedan 3 hoy» y la espera «Claude está escribiendo tu ejercicio… puede tardar hasta 2 minutos»; al terminar, abre `/practice/task/<id>`;
  - vacío: «Aún no has generado ejercicios» + «Generar el primero».
- CLI-LEARN:
  - enlace «Ejercicios generados por IA» en `/practice` (pestaña Reading and Use of English);
  - en el reproductor, la píldora cuando `origin === 'generated'`;
  - en resultados: «Los ejercicios generados no dan cromo ni cuentan para tus estadísticas.».

**Tests.**
- `toGenerationSchema` (TDD, cada tipo): sin palabras clave prohibidas, sin campos del servidor, `enum` en `answer`, todo `required`.
- Servicio con IA falsa: borrador válido → guardado y proyectado; inválido → reparación → válido; inválido dos veces → `AI_BAD_RESPONSE` con `issues`; tope; en curso; id monotónico tras borrar.
- Práctica con ítem generado: el intento no es primero, XP `ai_practice`, sin tarjeta de error, sin cromo, aceptar suma 3, reportar marca `flagged`; `GET /api/tasks/:id` devuelve `origin`.
- Estadísticas: generar y responder no cambia `summary`, `readiness` ni el álbum.
- Adaptador: forma de la petición (Opus, betas de respaldo, `effort: 'high'`, `max_tokens: 32000`, esquema).
- Cliente: lista, formulario, estados y borrado con confirmación.

**Aceptación.**
- [ ] Con `LEARNISH_AI_FAKE=1`, generar un Open Cloze crea `rue-p2-ai-0001`, se puede jugar, no da cromo y no cambia Progreso.
- [ ] Marcarlo, desmarcarlo y borrarlo funciona; el siguiente es `rue-p2-ai-0002`.

**Dueños.** CONTRACTS (tablas y repositorio), SRV-AI (servidor y adaptador), CLI-STUDY (páginas), CLI-LEARN (reproductor y enlace).

### R19. Feedback de Speaking con transcripción

**Qué hace.** Mientras grabas, el reconocimiento de voz del navegador transcribe en inglés (en-GB). La transcripción se guarda con la toma y puedes pedir a Claude que la evalúe con los criterios de Speaking que se pueden juzgar por escrito. La pronunciación no se evalúa.

**Datos.**
```sql
ALTER TABLE profile ADD COLUMN speech_consent_at INTEGER;
ALTER TABLE speaking_recording ADD COLUMN transcript      TEXT;
ALTER TABLE speaking_recording ADD COLUMN transcript_json TEXT;
CREATE TABLE speaking_ai_feedback ( … );   -- completo en §2.2
```

**Reglas.**
- **Consentimiento propio** (distinto del de IA):
  - la primera vez que vas a grabar con transcripción, un diálogo explica: «Para transcribir lo que dices, el navegador envía el audio a su servicio de reconocimiento de voz en línea (Microsoft en Edge, Google en Chrome). Learnish no envía el audio a ningún otro sitio y solo guarda el texto en tu PC.» [Activar la transcripción] [Ahora no];
  - se guarda en `profile.speechConsent`; el mismo interruptor está en Ajustes;
  - el servidor rechaza transcripciones sin consentimiento (409 `SPEECH_CONSENT_REQUIRED`).
- **Reconocimiento** (`features/speaking/recognition.js`):
  - `SpeechRecognition ?? webkitSpeechRecognition`, `lang 'en-GB'`, `continuous: true`, `interimResults: true`;
  - acumula los resultados finales y se reinicia en `onend` mientras siga grabando;
  - corre a la vez que `MediaRecorder`;
  - errores `not-allowed`, `service-not-allowed`, `network` y `audio-capture` pasan al modo manual.
- **Modo manual** (no hay API, el usuario no consintió o hubo error): banner «La transcripción automática no está disponible. Puedes grabar y autoevaluarte como siempre, o escribir tú lo que has dicho para pedir feedback.» y una caja de texto. Se guarda con `engine: 'manual'`.
- Tras parar: la transcripción se ve y se puede corregir («Corrige solo lo que el reconocimiento entendió mal»); si cambia, `edited: true`.
- Se guarda con `PUT …/transcript` tras subir la grabación. `wordCount` = palabras separadas por espacios.
- Pedir feedback: botón «Feedback con IA» sobre las últimas tomas con transcripción de esa tarea (≤ 8).
  - Mínimo 20 palabras en total (409 `TRANSCRIPT_TOO_SHORT`);
  - toda toma enviada debe tener transcripción (409 `TRANSCRIPT_MISSING`);
  - clave, consentimiento de IA y tope de **10 al día** (`feature = 'speaking'`).
- **Petición**: `AI_MODELS.speaking = 'claude-opus-5-5'`, respaldo de servidor como en Writing, `effort: 'high'`, `max_tokens: 16000`, `SPEAKING_FEEDBACK_SCHEMA`, timeout 120 s. Coste ≈ 0,05–0,15 US$.
- **Prompt** (inglés, `adapters/anthropic/speaking-prompt.js`):
  - examinador de Speaking del B2 First;
  - evalúa Grammar and Vocabulary, Discourse Management, Interactive Communication (en Part 2 solo la respuesta de seguimiento; en Parts 3 y 4 la reacción a las preguntas y los «partner lines») y Global Achievement, de 0 a 5;
  - **no evalúa Pronunciation** y lo dice en `transcriptCaveatEs`;
  - el texto es una transcripción automática: puntuación y mayúsculas poco fiables, sin pausas ni muletillas, así que no penaliza ortografía ni puntuación;
  - usa `wordsPerMinute` y la duración solo como pista de extensión;
  - todo lo explicativo en español con tuteo y las citas literales;
  - como mucho 8 correcciones y entre 3 y 6 frases útiles para la próxima vez.
- `SPEAKING_FEEDBACK_SCHEMA` (todos los objetos con `additionalProperties: false` y todo `required`):
  - `scores.{grammarVocabulary, discourseManagement, interactiveCommunication, globalAchievement}`, cada uno `{ score: enum 0–5, justificationEs }`;
  - `overallEs`, `strengthsEs[]` e `improvementsEs[]`;
  - `corrections[]`: `{ original, corrected, explanationEs, category: grammar|vocabulary|word-choice|cohesion|register }`;
  - `usefulLanguage[]`: `{ phrase, whenEs }`;
  - `taskAchievementEs` y `transcriptCaveatEs`.
- El feedback no cambia la autoevaluación, las estadísticas ni la XP (como el de Writing).
- Simulacros: sin cambios (sin transcripción ni feedback).

**REST.**
- `PUT /api/speaking/recordings/:id/transcript` `{ text (1–5000), lang: 'en-GB'|'en-US'|'en', engine: 'web-speech'|'manual', edited: boolean, confidence: number|null (0–1) }` → `{ recording }`. Errores: 404, 409 `SPEECH_CONSENT_REQUIRED` (solo con `engine: 'web-speech'`).
- `POST /api/speaking/feedback` `{ taskId, recordingIds: int[1..8] }` → 201 `{ feedback: SpeakingFeedbackRecord }`. Errores: 404 (tarea o grabación ajena a la tarea), 409 `TRANSCRIPT_MISSING`/`TRANSCRIPT_TOO_SHORT`/`AI_KEY_MISSING`/`AI_CONSENT_REQUIRED`/`AI_IN_PROGRESS`, 429 `AI_DAILY_LIMIT` y `AI_*`.
- `GET /api/speaking/feedback?taskId=` → `{ items: SpeakingFeedbackRecord[] }` (más reciente primero).
- `Recording` añade `transcript: RecordingTranscript|null`.

**Cliente.** CLI-LEARN:
- `features/speaking/recognition.js`, `SpeechConsentDialog.jsx`, `TranscriptEditor.jsx`, `SpeakingFeedbackPanel.jsx` y la integración en `SpeakingTaskPage`/`PhaseRun`/`RecordingList`;
- el panel muestra los 4 criterios con su justificación, una fila fija «Pronunciation: no se evalúa a partir de un texto», correcciones con el original en Literata y frases útiles;
- historial de feedback por tarea.

CLI-SHELL: interruptor de transcripción en Ajustes.

**Tests.**
- `recognition.js`: reductor de estados (idle → listening → final → error/manual), reinicio en `onend`, acumulación de finales, con un `SpeechRecognition` falso.
- Página: diálogo de consentimiento una sola vez, modo manual sin API, edición marca `edited`, petición de feedback, panel.
- Servicio: consentimiento de voz, mínimo de palabras, tomas de otra tarea, tope, registro `ai_call`.
- Adaptador: forma de la petición y validación Ajv.

**Aceptación.**
- [ ] En Edge, con consentimiento, la transcripción aparece al parar de grabar y se guarda con la toma.
- [ ] Sin API (o en el E2E), se puede escribir la transcripción y, con `LEARNISH_AI_FAKE=1`, recibir el feedback con la fila de pronunciación «no se evalúa».

**Dueños.** CONTRACTS (datos y repositorios), SRV-AI (servidor), CLI-LEARN (UI), CLI-SHELL (Ajustes).

### R20. Visita guiada, retos semanales y búsqueda tolerante

#### Visita guiada

**Qué hace.** Marcas sobre las secciones principales que explican la app paso a paso. Se puede saltar y repetir desde Ajustes.

**Datos.**
```sql
ALTER TABLE profile ADD COLUMN tour_done_at INTEGER;
```

**Reglas.**
- Pasos (escritorio; en móvil, las pestañas equivalentes de la barra inferior):

| Paso | Destino | Texto |
|---|---|---|
| 1 | Inicio (`data-nav="home"`) | Inicio: tu plan de hoy, la racha y el objetivo diario. |
| 2 | Teoría | Fichas de gramática con mini-test y guías de cada parte del examen. |
| 3 | Práctica | Todas las partes del examen. También puedes pedir ejercicios nuevos a la IA. |
| 4 | Simulacros | Exámenes completos con tiempo real y nota estimada. |
| 5 | Repaso | Tus errores vuelven justo antes de que los olvides. |
| 6 | Vocabulario | Tarjetas con repetición espaciada y pronunciación. |
| 7 | Progreso | Tu evolución por componente y si llegas al B2. |
| 8 | Logros | El álbum, las insignias y los retos de la semana. |
| 9 | Búsqueda (`data-tour="search"`) | Busca lo que quieras con Ctrl K, aunque lo escribas con erratas. |
| 10 | Racha y XP (`data-tour="streak"`) | Tu racha, con sus protectores, y tu XP. |
| 11 | Ajustes | Tamaño del texto, sonidos, recordatorio y tu clave de IA. |

- Un paso cuyo destino no está en el DOM se salta.
- Controles: «Anterior», «Siguiente» (en el último, «Terminar») y «Saltar visita» (también Esc), con «3 de 11».
- Diálogo con `aria-labelledby` y `aria-describedby`; foco atrapado mientras dura; foco devuelto al terminar; recorte del destino con `clip-path` y transición de 220 ms (con movimiento reducido, sin transición).
- Arranque automático **solo** al pulsar «Empezar» en `/welcome` (bandera de sesión), para no tapar nada que no lo espere (por ejemplo, los E2E, que completan el onboarding por API).
- Usuarios que ya tenían la app (`onboardingDone` y `tourDone = false`): una vez por sesión, toast «Novedades de Learnish 2.1: haz la visita guiada.» [Ver] [Ahora no]. «Ahora no» guarda `tourDone: true`.
- Terminar o saltar guarda `tourDone: true`. Ajustes → «Repetir la visita guiada» la lanza aunque ya esté hecha.

**REST.** `PATCH /api/profile` acepta `tourDone: boolean` (`true` fija `tour_done_at = now` si era `NULL`; `false` lo borra).

**Cliente.** CLI-SHELL: `app/tour/*` y `lib/tour/*` (motor), `data-tour` en la barra superior. CLI-STUDY: `data-tour="home-plan"` y `data-tour="home-challenges"` en Inicio (constantes de `lib/tour/targets.js`), que el motor usa como pasos opcionales.

**Tests.** `resolveTourSteps(steps, document)` (TDD: salta los que faltan, móvil frente a escritorio). Componente: navegación, Esc, foco, `tourDone`. Welcome lanza la visita; el toast de novedades sale una vez por sesión.

#### Retos semanales

**Qué hace.** Cada semana (de lunes a domingo) hay 3 retos generados por reglas, con 60 XP cada uno, visibles en Inicio y en Logros.

**Datos.**
```sql
CREATE TABLE weekly_challenge (
  week_start    TEXT    NOT NULL,
  slot          INTEGER NOT NULL CHECK (slot BETWEEN 1 AND 3),
  kind          TEXT    NOT NULL,
  target        INTEGER NOT NULL CHECK (target > 0),
  params_json   TEXT    NOT NULL DEFAULT '{}',
  xp            INTEGER NOT NULL CHECK (xp >= 0),
  created_at    INTEGER NOT NULL,
  completed_at  INTEGER,
  PRIMARY KEY (week_start, slot)
);
```

**Reglas** (`domain/challenges.js`, puro, TDD):
- Catálogo:

| `kind` | Título | Métrica de la semana | Objetivo |
|---|---|---|---|
| `answers` | Responde {n} preguntas | intentos de cualquier modo y origen | `clamp(redondeo a 10(anterior × 1,15), 40, 200)` (sin semana anterior: 40) |
| `minutes` | Estudia {n} minutos | `Σ study_day.minutes` | `clamp(redondeo a 10(anterior × 1,1), 60, 300)` |
| `component_answers` | Responde {n} preguntas de {componente} | intentos de ese componente | 30 |
| `writing_submit` | Entrega un Writing | entregas con texto | 1 |
| `speaking_assess` | Autoevalúa una parte de Speaking | autoevaluaciones | 1 |
| `goal_days` | Cumple el objetivo diario {n} días | días con `goal_met` | 5 si la semana anterior tuvo ≥ 4; si no, 4 |
| `vocab_reviews` | Repasa {n} tarjetas de vocabulario | repasos de vocabulario | 60 |
| `error_reviews` | Repasa {n} errores | repasos de errores | `clamp(errores activos, 10, 40)`; solo con ≥ 10 activos |
| `mock_paper` | Entrega un paper de simulacro | XP `mock_paper` de la semana | 1; solo en fase `consolidation` o `final` y con simulacros disponibles |
| `minitest_pass` | Aprueba un mini-test de teoría | XP `minitest_pass` de la semana | 1; solo si queda alguno sin aprobar |

- `weekIndex` = semanas enteras desde el lunes 2024-01-01.
- Hueco 1 (volumen): `answers` si `weekIndex` es par; `minutes` si es impar.
- Hueco 2 (foco): el componente foco del plan; si es objetivo, `component_answers`; si es Writing, `writing_submit`; si es Speaking, `speaking_assess`.
- Hueco 3 (hábito): de la lista elegible `[goal_days, vocab_reviews, error_reviews?, mock_paper?, minitest_pass?]`, el elemento `weekIndex % longitud`.
- Se crean la primera vez que se piden en la semana (`createWeek`, que nunca sobrescribe). El progreso se calcula al leer con `weekActivity` y `study_day`.
- Completar: dentro de `GamificationService.apply`, después de la XP de la operación (creando antes los retos de la semana si aún no existen), cada reto incompleto con progreso ≥ objetivo se completa y da `weekly_challenge` (60 XP, clave `challenge:<weekStart>:<slot>`), y entra en `rewards.challengesCompleted`. Cuenta para el objetivo diario.

**REST.**
- `GET /api/challenges/week` → `{ weekStart, weekEnd, daysLeft, items: WeeklyChallenge[] }`.
- `GET /api/challenges/history?weeks=` (1–26, por defecto 8) → `{ items: [{ weekStart, completed, total, xp }] }`.
- `Rewards` añade `challengesCompleted: [{ weekStart, slot, kind, titleEs, xp }]`.

**Cliente.** CLI-STUDY: `features/dashboard/ChallengesCard.jsx` (3 filas con barra, XpTag, «Quedan 3 días») y la sección «Retos de la semana» en `/achievements` con el historial. CLI-SHELL: celebración `challenge` (toast «Reto semanal superado: Responde 60 preguntas. +60 XP.»).

**Tests.** Dominio: objetivos en sus bordes, rotación determinista, elegibilidad, títulos. Servicio: creación idempotente, progreso, completar una sola vez con su XP dentro de `apply`. Repositorio (CONTRACTS): `weekActivity` con cada métrica. Cliente: tarjeta y sección.

#### Búsqueda tolerante a erratas

**Qué hace.** Si la búsqueda exacta no encuentra nada, se corrigen las erratas de las palabras con el vocabulario del índice y se busca otra vez: «condicinales» encuentra «Condicionales».

**Datos.**
```sql
CREATE VIRTUAL TABLE content_search_terms USING fts5vocab('content_search', 'row');
```

**Reglas** (`domain/fuzzy.js`, puro, TDD):
- Decisión: `fts5vocab` sobre el índice `unicode61` actual + distancia de edición, y **no** índice trigram. Motivos:
  - el trigram da subcadenas, no erratas;
  - duplicaría el índice;
  - exigiría ordenar a mano consultas OR de trigramas;
  - la vista de vocabulario es en vivo y no hay que sincronizar nada.
- Solo se corrige si la búsqueda exacta devuelve 0 resultados.
- Para cada token de la consulta (normalizado: NFKD, sin marcas diacríticas y en minúsculas) con ≥ 4 letras y sin ningún término que empiece por él: distancia máxima 1 (4–5 letras) o 2 (≥ 6 letras), con distancia de Damerau-Levenshtein restringida (OSA).
- Gana el término de menor distancia; a igual distancia, el de más documentos; luego, orden alfabético. Sin candidato, el token queda igual.
- Si algún token cambió, se repite la búsqueda con la consulta corregida y la respuesta lleva `correctedQuery`.
- Los términos se cachean en el servicio por `content.getMeta().hash` (`content.listSearchTerms()` filtra términos de < 3 caracteres y solo numéricos).
- Los simulacros siguen fuera porque no están en el índice; los ítems generados tampoco se indexan.

**REST.** `GET /api/search` añade `correctedQuery: string|null`.

**Cliente.** CLI-SHELL: `app/CommandPalette.jsx` y `features/search/SearchPage.jsx` muestran «Sin resultados para «condicinales». Mostrando resultados de «condicionales».».

**Tests.** OSA (transposiciones, sustituciones, límites), elección del candidato, sin corrección con resultados exactos. Servicio con fixtures: «condicinales» → teoría de condicionales; «xyzq» → sin resultados y `correctedQuery: null`. Repositorio: `listSearchTerms` con los dos drivers.

**Aceptación R20.**
- [ ] Tras el onboarding se lanza la visita guiada; se puede saltar con Esc y repetir desde Ajustes.
- [ ] Inicio muestra 3 retos; completar uno da 60 XP una sola vez y aparece en Logros.
- [ ] Ctrl K con «condicinales» abre la ficha de condicionales e indica la corrección.

**Dueños.** CONTRACTS (tablas, campo, `listSearchTerms` y `weekActivity`), SRV-CORE (dominio, servicios y rutas), CLI-SHELL (visita, celebración y búsqueda), CLI-STUDY (retos en Inicio y Logros, marcas `data-tour`).

---

## 2. Contratos compartidos (agente CONTRACTS)

CONTRACTS deja en `main` todo lo que más de un agente necesita, para que en la ola paralela nadie toque un fichero compartido. Implementa la capa de datos completa (es la costura entre SRV-CORE y SRV-AI) y deja cada campo nuevo de la API con valor neutro.

### 2.1 Entregas y orden

| Fusión | Rama | Contenido | Desbloquea |
|---|---|---|---|
| C-1 | `agent/v21-contracts-client` | §2.8–§2.11 | CLI-SHELL, CLI-LEARN, CLI-STUDY |
| C-2 | `agent/v21-contracts-server` | §2.2–§2.7 | SRV-CORE, SRV-AI |

Es el mismo agente: termina C-1, el orquestador la fusiona y la ola de cliente arranca mientras CONTRACTS hace C-2. Cada fusión deja `main` en verde (lint, tests, build y E2E actuales).

### 2.2 Migración 002 (SQL completo)

Fichero `server/src/adapters/sqlite/migrations/002_v21.sql`:

```sql
-- 002_v21.sql: LEARNISH v2.1 (docs/plan/MEJORAS.md §2.2).
-- Solo añade columnas con valor por defecto, tablas e índices. No reconstruye ninguna tabla.

-- ---------- Perfil (R3, R5, R9, R11, R14, R15, R19, R20) ----------
ALTER TABLE profile ADD COLUMN reading_size      TEXT    NOT NULL DEFAULT 'm'      CHECK (reading_size IN ('s','m','l','xl'));
ALTER TABLE profile ADD COLUMN contrast          TEXT    NOT NULL DEFAULT 'system' CHECK (contrast IN ('system','more'));
ALTER TABLE profile ADD COLUMN sounds            INTEGER NOT NULL DEFAULT 0        CHECK (sounds IN (0,1));
ALTER TABLE profile ADD COLUMN reminder_enabled  INTEGER NOT NULL DEFAULT 0        CHECK (reminder_enabled IN (0,1));
ALTER TABLE profile ADD COLUMN reminder_time     TEXT    NOT NULL DEFAULT '19:00'  CHECK (reminder_time GLOB '[0-2][0-9]:[0-5][0-9]' AND reminder_time <= '23:59');
ALTER TABLE profile ADD COLUMN speech_consent_at INTEGER;
ALTER TABLE profile ADD COLUMN tour_done_at      INTEGER;
ALTER TABLE profile ADD COLUMN target_scale      INTEGER NOT NULL DEFAULT 160      CHECK (target_scale IN (160,173,180));
ALTER TABLE profile ADD COLUMN weekly_seen_week  TEXT;

-- ---------- Clave de Anthropic cifrada en reposo (R16) ----------
ALTER TABLE app_secret ADD COLUMN cipher TEXT NOT NULL DEFAULT 'plain' CHECK (cipher IN ('plain','dpapi','aes-gcm'));
ALTER TABLE app_secret ADD COLUMN last4  TEXT;
UPDATE app_secret SET last4 = substr(value, -4) WHERE last4 IS NULL;

-- ---------- Evidencia de Reading 5 y 7 (R8) ----------
ALTER TABLE content_question ADD COLUMN evidence TEXT;   -- cita literal; NULL salvo rue.p5 y rue.p7
DELETE FROM content_meta;                                -- obliga a reproyectar content/ en este arranque

-- ---------- Búsqueda tolerante a erratas (R20) ----------
CREATE VIRTUAL TABLE content_search_terms USING fts5vocab('content_search', 'row');

-- ---------- Protectores de racha (R11) ----------
CREATE TABLE streak_freeze (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  kind        TEXT    NOT NULL CHECK (kind IN ('earned','used')),
  day_key     TEXT    NOT NULL,      -- earned: día en que se ganó · used: día sin estudio que protege
  created_at  INTEGER NOT NULL,
  UNIQUE (kind, day_key)
);

-- ---------- Retos semanales (R20) ----------
CREATE TABLE weekly_challenge (
  week_start    TEXT    NOT NULL,    -- lunes 'YYYY-MM-DD'
  slot          INTEGER NOT NULL CHECK (slot BETWEEN 1 AND 3),
  kind          TEXT    NOT NULL,
  target        INTEGER NOT NULL CHECK (target > 0),
  params_json   TEXT    NOT NULL DEFAULT '{}',
  xp            INTEGER NOT NULL CHECK (xp >= 0),
  created_at    INTEGER NOT NULL,
  completed_at  INTEGER,
  PRIMARY KEY (week_start, slot)
);

-- ---------- IA: registro común de llamadas (R10, R18, R19) ----------
CREATE TABLE ai_call (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  feature             TEXT    NOT NULL CHECK (feature IN ('explain','generate','generate_repair','speaking')),
  ref_type            TEXT,                    -- 'attempt' | 'generated_task' | 'speaking_task'
  ref_id              TEXT,
  day_key             TEXT    NOT NULL,
  model               TEXT    NOT NULL,
  status              TEXT    NOT NULL CHECK (status IN ('pending','ok','error')),
  error_code          TEXT,
  input_tokens        INTEGER,
  output_tokens       INTEGER,
  cache_read_tokens   INTEGER,
  cache_write_tokens  INTEGER,
  requested_at        INTEGER NOT NULL,
  finished_at         INTEGER
);
CREATE INDEX ix_ai_call_day ON ai_call(day_key, feature);

-- ---------- IA: explicaciones de errores (R10) ----------
CREATE TABLE ai_explanation (
  question_id   TEXT    NOT NULL,
  response_key  TEXT    NOT NULL,    -- 'choice:2' | 'text:<normalize(texto)>'
  key_hash      TEXT    NOT NULL,    -- 16 hex de sha256(key_json || explanation_es)
  model         TEXT    NOT NULL,
  payload_json  TEXT    NOT NULL,    -- { whyWrongEs, whyRightEs, tipEs }
  created_at    INTEGER NOT NULL,
  PRIMARY KEY (question_id, response_key)
);

-- ---------- IA: ítems generados (R18) ----------
CREATE TABLE generated_task (
  id             TEXT PRIMARY KEY,             -- '<slug>-ai-NNNN', p. ej. 'rue-p2-ai-0007'
  type           TEXT    NOT NULL CHECK (type IN ('rue.p1','rue.p2','rue.p3','rue.p4','rue.p5')),
  title          TEXT    NOT NULL,
  difficulty     INTEGER NOT NULL CHECK (difficulty BETWEEN 1 AND 3),
  tags_json      TEXT    NOT NULL DEFAULT '[]',
  topic          TEXT,
  status         TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active','flagged')),
  flag_note      TEXT,
  source_json    TEXT    NOT NULL,             -- JSON de autor completo tal como lo validó el validador
  public_json    TEXT    NOT NULL,             -- publicPayload proyectado (sin claves ni evidencias)
  warnings_json  TEXT    NOT NULL DEFAULT '[]',
  model          TEXT    NOT NULL,
  created_at     INTEGER NOT NULL,
  flagged_at     INTEGER
);
CREATE INDEX ix_generated_task_created ON generated_task(created_at);

CREATE TABLE generated_question (
  id              TEXT PRIMARY KEY,            -- '<taskId>.<n>'
  task_id         TEXT    NOT NULL REFERENCES generated_task(id) ON DELETE CASCADE,
  n               INTEGER NOT NULL,
  component       TEXT    NOT NULL CHECK (component IN ('reading','use-of-english')),
  format          TEXT    NOT NULL CHECK (format IN ('choice','text','kwt')),
  marks           INTEGER NOT NULL CHECK (marks IN (1,2)),
  key_json        TEXT    NOT NULL,
  explanation_es  TEXT    NOT NULL,
  evidence        TEXT,
  tags_json       TEXT    NOT NULL DEFAULT '[]',
  review_mode     TEXT    NOT NULL CHECK (review_mode IN ('item','task')),
  context_json    TEXT
);
CREATE INDEX ix_generated_question_task ON generated_question(task_id, n);

-- ---------- Speaking: transcripción y feedback de IA (R19) ----------
ALTER TABLE speaking_recording ADD COLUMN transcript      TEXT;
ALTER TABLE speaking_recording ADD COLUMN transcript_json TEXT;   -- { lang, engine, edited, confidence, wordCount, savedAt }

CREATE TABLE speaking_ai_feedback (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id             TEXT    NOT NULL,
  recording_ids_json  TEXT    NOT NULL,      -- [12, 13]
  transcripts_json    TEXT    NOT NULL,      -- [{ recordingId, promptIndex, text, wordCount }] tal como se enviaron
  feedback_json       TEXT    NOT NULL,
  model               TEXT    NOT NULL,
  created_at          INTEGER NOT NULL,
  day_key             TEXT    NOT NULL
);
CREATE INDEX ix_speaking_ai_feedback_task ON speaking_ai_feedback(task_id, created_at);
```

Tests obligatorios de la migración:
- desde vacío hasta la versión 2;
- desde una base v1 con datos (perfil, clave en claro, intentos y grabaciones) hasta la 2: datos intactos, `last4` relleno, `cipher = 'plain'` y `content_meta` vacío;
- segunda ejecución sin efectos;
- `VACUUM INTO` de una base migrada funciona;
- esquema idéntico con los dos drivers (el de `better-sqlite3` se salta si no carga).

### 2.3 Puertos y `PORT_METHODS`

`SYNC_ADAPTER_KEYS` añade `streakFreezes`, `challenges`, `aiUsage` y `generated`. Cada método nuevo tiene implementación SQLite, doble en `server/test/fakes/` y suite de contrato. Ninguna firma existente cambia salvo donde se indica.

| Puerto | Métodos nuevos o cambiados |
|---|---|
| `profile` | Sin métodos nuevos. `Profile` añade `readingSize`, `contrast`, `sounds`, `reminderEnabled`, `reminderTime`, `speechConsentAt`, `tourDoneAt`, `targetScale` y `weeklySeenWeek` (columnas de §2.2). |
| `secrets` | `getApiKey(): string \| null` descifra (con caché; `null` si no puede). `setApiKey(key, at)` cifra y guarda `last4` y `cipher`. `getApiKeyMeta()` añade `cipher: 'plain'\|'dpapi'\|'aes-gcm'\|null` y `readable: boolean\|null` y usa `last4`. **Nuevo** `ensureEncrypted(): boolean`: vuelve a cifrar la fila `plain` con el cifrador configurado; `false` si no había nada o el cifrador es `plain`. |
| `content` | **Nuevo** `listSearchTerms(): {term: string, docs: number}[]`. `QuestionRecord` añade `evidence: string\|null`; `replaceAll` lo guarda y las lecturas lo devuelven. |
| `attempts` | **Nuevo** `listFirstAttempts(q: {component?: Component, sinceDay?: DayKey, limit: number}): FirstAttemptRow[]` (las `limit` más recientes, devueltas en orden cronológico ascendente; une `content_task` para el título). **Nuevo** `firstAttemptsByWeek(q?: {sinceDay?: DayKey}): {weekStart: DayKey, component: Component, score: number, maxScore: number, count: number}[]` (lunes calculado en SQL desde `day_key`). |
| `speaking` | **Nuevo** `saveTranscript(recordingId, t: {text: string, meta: TranscriptMeta}): RecordingRecord \| null`. `RecordingRecord` añade `transcript: string\|null` y `transcriptMeta: TranscriptMeta\|null`. **Nuevo** `insertAiFeedback(f: NewSpeakingAiFeedback): SpeakingAiFeedbackRecord`. **Nuevo** `listAiFeedback(q: {taskId: string}): SpeakingAiFeedbackRecord[]` (más reciente primero). |
| `streakFreezes` (nuevo) | `listEarnedDays(): DayKey[]` · `listUsedDays(): DayKey[]` · `balance(): number` · `earn(day, at): boolean` (`false` si ya se ganó ese día) · `use(days: DayKey[], at): number` (cuántos insertó). |
| `challenges` (nuevo) | `getWeek(weekStart): WeeklyChallengeRecord[]` (por `slot`) · `createWeek(weekStart, items: {slot, kind, target, params, xp}[], at): boolean` (`false` si ya existía; nunca sobrescribe) · `complete(weekStart, slot, at): boolean` · `listWeeks(limit): {weekStart, total, completed, xp}[]` (más reciente primero) · `weekActivity(fromDay, toDay): WeekActivity`. |
| `aiUsage` (nuevo) | `insertCall(c: {feature, refType?, refId?, dayKey, model, requestedAt}): number` · `finishCall(id, p: {status, errorCode?, model?, refId?, inputTokens?, outputTokens?, cacheReadTokens?, cacheWriteTokens?, finishedAt}): void` · `countBilledForDay(feature, day): number` (filas `pending` u `ok`, más `error` con `AI_REFUSED` o `AI_BAD_RESPONSE`) · `hasPending(feature, sinceAt): boolean` · `expirePending(q: {olderThan, finishedAt}): number` (→ `error` con `AI_UNAVAILABLE`) · `usageForDay(day): {feature, calls, billedCalls, inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens}[]` · `getExplanation(questionId, responseKey): {keyHash, model, payload, createdAt} \| null` · `saveExplanation(e: {questionId, responseKey, keyHash, model, payload, createdAt}): void` (upsert). |
| `generated` (nuevo) | `nextSequence(): number` (incremento atómico de `app_kv['generated_seq']`, con `RETURNING`) · `insert(task: NewGeneratedTask, questions: QuestionRecord[]): void` · `getTask(id): GeneratedTaskRecord \| null` · `list(filter?: {type?, status?}): GeneratedTaskRecord[]` (más reciente primero) · `getQuestion(id): QuestionRecord \| null` · `listQuestions(taskId): QuestionRecord[]` · `setStatus(id, status, note: string\|null, at): GeneratedTaskRecord \| null` · `remove(id): boolean`. |
| `ai` (asíncrono) | **Nuevo** `explainMistake(input: ExplainInput, apiKey): Promise<{explanation: ExplanationPayload, model, usage: AiUsage}>` · **nuevo** `generateTask(input: GenerateInput, apiKey): Promise<{draft: object, model, usage: AiUsage}>` · **nuevo** `reviewSpeaking(input: SpeakingReviewInput, apiKey): Promise<{feedback: SpeakingFeedback, model, usage: AiUsage}>` · `testKey(apiKey)` → `{ok: true, unavailableModels: string[]} \| {ok: false, code, message}` (comprueba con `models.retrieve` cada modelo distinto de `AI_MODELS`; falla solo si falla el de Writing). |

`WeekActivity` = `{ answers: number, answersByComponent: { reading: number, 'use-of-english': number, listening: number }, errorReviews: number, vocabReviews: number, writingSubmitted: number, speakingAssessed: number, mockPapers: number, minitestsPassed: number }`. Fuentes:
- `question_attempt.day_key` para las respuestas;
- `srs_review` para los repasos;
- `writing_submission` entregadas con `word_count > 0` para las entregas;
- `speaking_assessment.day_key` para las autoevaluaciones;
- `xp_event` con `source IN ('mock_paper','minitest_pass')` y `day_key` para papers y mini-tests.

Fábricas: `createSqliteAdapters(db, { clock, DomainError, cipher = plainCipher })`. CONTRACTS exporta `plainCipher = { name: 'plain', encrypt: (s) => s, decrypt: (s) => s }` en `adapters/sqlite/index.js`; SRV-CORE pasa el real desde `main.js`.

### 2.4 Typedefs del servidor (`server/src/types.js`)

| Typedef | Campos |
|---|---|
| `Profile` (amplía) | `+ readingSize: 's'\|'m'\|'l'\|'xl', contrast: 'system'\|'more', sounds: boolean, reminderEnabled: boolean, reminderTime: string, speechConsentAt: number\|null, tourDoneAt: number\|null, targetScale: 160\|173\|180, weeklySeenWeek: DayKey\|null` |
| `Pool` (amplía) | `'practice'\|'mock'\|'minitest'\|'generated'` (`generated` solo en `GeneratedTaskRecord`) |
| `QuestionRecord` (amplía) | `+ evidence: string\|null` |
| `SecretCipher` | `{ name: 'plain'\|'dpapi'\|'aes-gcm', encrypt(plain: string): string, decrypt(stored: string): string }` (síncrono) |
| `FirstAttemptRow` | `{ attemptId, questionId, taskId, taskTitle: string\|null, n, component, isCorrect: boolean, partial: boolean, answeredAt, dayKey }` |
| `WeeklyChallengeRecord` | `{ weekStart, slot: 1\|2\|3, kind, target, params: object, xp, createdAt, completedAt: number\|null }` |
| `NewGeneratedTask` | `{ id, type, title, difficulty, tags: string[], topic: string\|null, source: object, publicPayload: object, warnings: string[], model, createdAt }` |
| `GeneratedTaskRecord` | `TaskRecord & { pool: 'generated', status: 'active'\|'flagged', topic, model, warnings: string[], flagNote: string\|null, createdAt, flaggedAt: number\|null }` |
| `TranscriptMeta` | `{ lang: 'en-GB'\|'en-US'\|'en', engine: 'web-speech'\|'manual', edited: boolean, confidence: number\|null, wordCount: number, savedAt: number }` |
| `NewSpeakingAiFeedback` / `SpeakingAiFeedbackRecord` | `{ taskId, recordingIds: number[], transcripts: {recordingId, promptIndex, text, wordCount}[], feedback: SpeakingFeedback, model, createdAt, dayKey }` (+ `id` en el registro) |
| `AiUsage` | `{ inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens }` |
| `ExplainInput` | `{ taskType, component, format, instructions, context: { sentence?, options?, stem?, keyword?, before?, after?, passage?, evidence?, sentences?, script? }, question: { n, stem?, options? }, responseText: string, score, maxScore, reason: string\|null, correctAnswers: string[], explanationEs }` |
| `ExplanationPayload` | `{ whyWrongEs, whyRightEs, tipEs }` |
| `GenerateInput` | `{ type, difficulty, topic: string\|null, avoidTitles: string[], repair: { previous: object, issues: string[] } \| null }` |
| `SpeakingReviewInput` | `{ taskType, part, task: { title, examinerPrompt?, questions?, question?, followUp?, scenes?: {caption, description}[], centralQuestion?, prompts?, decisionQuestion? }, takes: { recordingId, promptIndex, promptText: string\|null, transcript, wordCount, durationMs, wordsPerMinute, engine, edited }[] }` |
| `SpeakingFeedback` | el de `SPEAKING_FEEDBACK_SCHEMA` (R19) |
| `Rewards` (amplía) | `streak: { current, longest, extendedToday, freezes: number, freezeEarned: boolean }`, `+ challengesCompleted: { weekStart, slot, kind, titleEs, xp }[]` |

### 2.5 Perfil: campos, valores por defecto y validación

| Campo (API) | Columna | Por defecto | `PATCH /api/profile` | Mensaje si no vale |
|---|---|---|---|---|
| `readingSize` | `reading_size` | `'m'` | `enum ['s','m','l','xl']` | «Tamaño de texto no válido.» |
| `contrast` | `contrast` | `'system'` | `enum ['system','more']` | «Preferencia de contraste no válida.» |
| `sounds` | `sounds` | `false` | `boolean` | «Valor no válido.» |
| `reminderEnabled` | `reminder_enabled` | `false` | `boolean` | «Valor no válido.» |
| `reminderTime` | `reminder_time` | `'19:00'` | `string`, `pattern '^([01]\d\|2[0-3]):[0-5]\d$'` | «La hora debe tener el formato HH:MM.» |
| `speechConsent` | `speech_consent_at` | `false` | `boolean` (`true` fija `now` si era `NULL`; `false` lo borra) | «Valor no válido.» |
| `tourDone` | `tour_done_at` | `false` | `boolean` (misma regla) | «Valor no válido.» |
| `targetScale` | `target_scale` | `160` | `enum [160,173,180]` | «Objetivo no válido.» |
| `weeklySeenWeek` | `weekly_seen_week` | `null` | `day` o `null`; debe ser lunes y no posterior al lunes actual | «La semana debe empezar en lunes.» |

`GET /api/profile` devuelve los 9 campos (los consentimientos y la visita como booleanos). CONTRACTS los implementa entero en `services/profile.js`, `http/routes/progress.js` y el repositorio.

### 2.6 Contrato REST v2.1 (índice)

| Método y ruta | Requisito | Implementa | Método del cliente |
|---|---|---|---|
| `GET/PATCH /api/profile` (campos nuevos) | R3, R5, R9, R11, R14, R15, R19, R20 | CONTRACTS | `getProfile`, `updateProfile` |
| `GET /api/settings/ai` (campos nuevos) | R10, R16, R18, R19 | CONTRACTS (vista), SRV-CORE (`keyStorage` real) | `getAiSettings` |
| `GET /api/health` (+ `lastBackupDay`, `aiFake`) | R4 | CONTRACTS | `getHealth` |
| `GET /api/gamification` (+ protectores) | R11 | CONTRACTS (neutro), SRV-CORE | `getGamification` |
| `GET /api/search` (+ `correctedQuery`) | R20 | CONTRACTS (neutro), SRV-CORE | `search` |
| `GET /api/tasks/:id` (+ `origin`, `generated`) | R18 | CONTRACTS (neutro), SRV-AI | `getTask` |
| `GET /api/progress/summary` (+ campos de `mocks`) | R7 | SRV-CORE | `getProgressSummary` |
| `GET /api/exam-sessions/:id/report` (+ `attemptId`, `evidence`) | R8, R10 | SRV-CORE | `getExamReport` |
| `GET /api/progress/components` | R9 | SRV-CORE | `getComponentSeries` |
| `GET /api/progress/answers` | R9 | SRV-CORE | `getAnswerStrip` |
| `GET /api/progress/readiness` | R9 | SRV-CORE | `getReadiness` |
| `GET /api/progress/weekly` | R11 | SRV-CORE | `getWeeklySummary` |
| `GET /api/challenges/week` | R20 | SRV-CORE | `getWeekChallenges` |
| `GET /api/challenges/history` | R20 | SRV-CORE | `getChallengeHistory` |
| `POST /api/practice/attempts/:attemptId/explanation` | R10 | SRV-AI | `explainAttempt` |
| `POST /api/generated` | R18 | SRV-AI | `generateTask` |
| `GET /api/generated` | R18 | SRV-AI | `listGeneratedTasks` |
| `PATCH /api/generated/:id` | R18 | SRV-AI | `updateGeneratedTask` |
| `DELETE /api/generated/:id` | R18 | SRV-AI | `deleteGeneratedTask` |
| `PUT /api/speaking/recordings/:id/transcript` | R19 | SRV-AI | `saveRecordingTranscript` |
| `POST /api/speaking/feedback` | R19 | SRV-AI | `requestSpeakingFeedback` |
| `GET /api/speaking/feedback` | R19 | SRV-AI | `listSpeakingFeedback` |

Validación de rutas: `params` con `contentId`/`intId` de `http/schemas.js`; `query` con enteros acotados; cuerpos con `object(...)` y `additionalProperties: false`. Generadas: `id` con `pattern '^rue-p[1-5]-ai-[0-9]{4}$'`.

**Códigos de error nuevos** (CONTRACTS los añade a `STATUS` de `http/errors.js`):

| Código | HTTP | Cuándo |
|---|---|---|
| `NOT_WRONG` | 409 | Explicar un intento con la nota completa. |
| `SPEECH_CONSENT_REQUIRED` | 409 | Transcripción `web-speech` sin consentimiento de voz. |
| `TRANSCRIPT_MISSING` | 409 | Feedback de Speaking con una toma sin transcripción. |
| `TRANSCRIPT_TOO_SHORT` | 409 | Menos de 20 palabras en total. |

`AI_IN_PROGRESS`, `AI_DAILY_LIMIT` y los demás `AI_*` se reutilizan con mensajes por función.

### 2.7 Servidor: valores neutros, configuración y registros

| Fichero | Qué deja CONTRACTS |
|---|---|
| `config.js` | `APP_VERSION = '2.1.0'`. `AI_MODELS = { writing: 'claude-opus-5-5', explain: 'claude-haiku-5-5', generate: 'claude-opus-5-5', speaking: 'claude-opus-5-5' }`. `AI_LIMITS = { writing: 20, explain: 30, generate: 5, speaking: 10 }`. `AI_EFFORT = { explain: 'medium', generate: 'high', speaking: 'high' }`. `AI_TIMEOUTS_MS = { writing: 120000, explain: 30000, generate: 240000, speaking: 120000 }`. `AI_PRICES_USD_PER_MTOK = { 'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 }, 'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 }, 'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 } }`. En `loadConfig`: `aiFake: env.LEARNISH_AI_FAKE === '1'` y `secretCipher: env.LEARNISH_SECRET_CIPHER ?? 'auto'`. `AI_MODEL` se mantiene como alias de `AI_MODELS.writing`. |
| `domain/xp.js` | Etiquetas y reglas `ai_practice` («Pregunta de un ejercicio generado por IA»: 4 si nota completa, 1 si no) y `weekly_challenge` («Reto semanal superado»: el `xp` del reto). Tests. |
| `content-schema/project.js`, `adapters/sqlite/repositories/content.js`, `domain/grading.js`, `services/attempt-recorder.js` | Cadena de `evidence` de R8 completa (proyección → repositorio → `gradeAnswer` → `gradeDto`), con sus tests. |
| `services/gamification.js` | `rewards.streak.freezes = 0`, `rewards.streak.freezeEarned = false`, `rewards.challengesCompleted = []`; en `overview`: `streak.freezes = { available: 0, max: 2, nextAtStreak: null, frozenDays: [], lastUsedDay: null }` y `week.days[].frozen = false`. Un método `settleStreak(day)` que devuelve `{ used: [] }`. |
| `services/search.js` | `correctedQuery: null`. |
| `services/content.js` | `getTask` devuelve `origin: 'content'` y `generated: null`. |
| `services/profile.js` | Perfil completo (§2.5). Ajustes de IA con `features: [{ id, labelEs, model, dailyLimit, usedToday, costEstimateUsd }]` para `writing` (de `ai_request`, como ahora), `explain`, `generate` y `speaking` (de `aiUsage.countBilledForDay`). Coste orientativo: «0,07–0,17», «< 0,01», «0,05–0,30» y «0,05–0,15». Además `keyStorage` (de `meta.cipher`), `keyReadable` y `spentTodayUsd` (tokens del día × `AI_PRICES_USD_PER_MTOK`). Se conservan `dailyLimit`, `usedToday` y `costEstimateUsd` (de Writing). |
| `services/system.js` | `health()` con `lastBackupDay` (`kv.get('last_backup_day')`) y `aiFake`. |
| `services/ai-study.js` (nuevo) | `createAiStudyService({ adapters, clock, ai, gamification, config })` con los métodos `explain`, `generate`, `listGenerated`, `updateGenerated`, `removeGenerated`, `saveTranscript`, `requestSpeakingFeedback` y `listSpeakingFeedback`; cada uno lanza `DomainError('NOT_FOUND', 'Esta función está en camino.')`. Registrado en `services/index.js` como `aiStudy`. |
| `http/routes/ai.js` (nuevo) | `export function aiRoutes(app, services) {}` vacío, registrado en `http/routes/index.js`. |
| `http/errors.js` | Los 4 códigos de §2.6. |
| `adapters/anthropic/client.js` | Firma `createAnthropicClient({ models = AI_MODELS, timeouts = AI_TIMEOUTS_MS, createSdkClient, AiError })`; Writing usa `models.writing`; `explainMistake`, `generateTask` y `reviewSpeaking` lanzan `AiError('AI_UNAVAILABLE')`; `testKey` devuelve `unavailableModels: []`. |
| `adapters/anthropic/fake.js` (nuevo) | `createFakeAnthropicClient()` para `LEARNISH_AI_FAKE=1`: Writing devuelve el feedback de ejemplo de los tests y el resto, `AI_UNAVAILABLE`. |
| `main.js` | Crea `ai = config.aiFake ? createFakeAnthropicClient() : createAnthropicClient({ models: AI_MODELS, timeouts: AI_TIMEOUTS_MS, AiError })` y pasa `cipher: plainCipher`, `aiModels: AI_MODELS` y `aiLimits: AI_LIMITS` a la composición. Con `aiFake`, avisa en consola «IA simulada (solo pruebas)». |
| `server/test/fakes/**` | Dobles completos de los métodos nuevos (§2.3). `createFakeAi` con colas programables `nextExplain()`, `nextGenerate()` y `nextSpeaking()`, y `testKey` → `{ ok: true, unavailableModels: [] }`. |
| `server/test/contracts/**` | Suites nuevas `streak-freezes`, `challenges`, `ai-usage` y `generated`, y casos nuevos en `attempts`, `content`, `speaking`, `secrets` y `profile`. Se ejecutan contra SQLite y contra los dobles. |
| `playwright.config.js` | `webServer.env` añade `LEARNISH_AI_FAKE: '1'` y `LEARNISH_SECRET_CIPHER: 'aes-gcm'` (E2E deterministas y sin PowerShell). |

### 2.8 Cliente: métodos de la API (`client/src/lib/api/client.js`)

| Método | Firma | Petición |
|---|---|---|
| `getComponentSeries` | `(q?: { days?: number }, o)` | `GET /progress/components` |
| `getAnswerStrip` | `(q?: { component?: Component, days?: number, limit?: number }, o)` | `GET /progress/answers` |
| `getReadiness` | `(o)` | `GET /progress/readiness` |
| `getWeeklySummary` | `(q?: { week?: string }, o)` | `GET /progress/weekly` |
| `getWeekChallenges` | `(o)` | `GET /challenges/week` |
| `getChallengeHistory` | `(q?: { weeks?: number }, o)` | `GET /challenges/history` |
| `explainAttempt` | `(attemptId: number, o)` | `POST /practice/attempts/:attemptId/explanation`, timeout 45 s |
| `generateTask` | `(input: { type: GenerationType, difficulty?: 1\|2\|3, topic?: string }, o)` | `POST /generated`, timeout 270 s |
| `listGeneratedTasks` | `(q?: { type?: GenerationType, status?: 'active'\|'flagged' }, o)` | `GET /generated` |
| `updateGeneratedTask` | `(id: string, patch: { status: 'active'\|'flagged', note?: string }, o)` | `PATCH /generated/:id` |
| `deleteGeneratedTask` | `(id: string, o)` | `DELETE /generated/:id` |
| `saveRecordingTranscript` | `(recordingId: number, input: { text, lang, engine, edited, confidence }, o)` | `PUT /speaking/recordings/:id/transcript` |
| `requestSpeakingFeedback` | `(input: { taskId: string, recordingIds: number[] }, o)` | `POST /speaking/feedback`, timeout 150 s |
| `listSpeakingFeedback` | `(q: { taskId: string }, o)` | `GET /speaking/feedback` |

Con test por método (ruta, verbo, cuerpo, cabecera `X-Learnish-Client` y timeouts largos).

### 2.9 Cliente: claves de consulta (`client/src/lib/query/keys.js`)

```js
progress: {
  all: ['progress'],
  summary: (days) => ['progress', 'summary', days ?? null],
  history: (days) => ['progress', 'history', days ?? null],
  components: (days) => ['progress', 'components', days ?? null],
  answers: (component, days, limit) => ['progress', 'answers', component ?? null, days ?? null, limit ?? null],
  readiness: ['progress', 'readiness'],
  weekly: (week) => ['progress', 'weekly', week ?? null],
},
challenges: { all: ['challenges'], week: ['challenges', 'week'], history: (weeks) => ['challenges', 'history', weeks ?? null] },
generated: { all: ['generated'], list: (filters = {}) => ['generated', 'list', filters] },
explanation: (attemptId) => ['explanation', attemptId],
speaking: { /* las de ahora */ feedback: (taskId) => ['speaking', 'feedback', taskId] },

export const REWARD_INVALIDATIONS = [qk.gamification, qk.album, qk.progress.all, qk.plan.today, qk.review.summary, qk.challenges.all];
```

### 2.10 Cliente: typedefs (`client/src/lib/api/types.js`)

| Typedef | Campos |
|---|---|
| `Profile` (amplía) | `readingSize, contrast, sounds, reminderEnabled, reminderTime, speechConsent: boolean, tourDone: boolean, targetScale, weeklySeenWeek` |
| `GradeResult` (amplía) | `evidence?: string` |
| `Rewards` (amplía) | `streak.freezes: number`, `streak.freezeEarned: boolean`, `challengesCompleted: { weekStart, slot, kind, titleEs, xp }[]` |
| `Gamification` (amplía) | `streak.freezes: { available, max, nextAtStreak, frozenDays, lastUsedDay }`, `week.days[].frozen` |
| `SearchResult` (amplía) | `correctedQuery: string\|null` |
| `AiSettings` (amplía) | `features: AiFeatureUsage[]`, `keyStorage`, `keyReadable`, `spentTodayUsd` |
| `AiFeatureUsage` | `{ id: 'writing'\|'explain'\|'generate'\|'speaking', labelEs, model, dailyLimit, usedToday, costEstimateUsd }` |
| `Health` (amplía) | `lastBackupDay: string\|null`, `aiFake: boolean` |
| `TaskDetail` | `{ task, progress, origin: 'content'\|'generated', generated: { status, model, createdAt, topic, flagNote, warnings } \| null }` |
| `ComponentSeries` | `{ windowDays: number\|null, weeks: string[], series: { component, labelEs, points: { week, accuracy: number\|null, count }[] }[] }` |
| `AnswerStripItem` | `{ attemptId, questionId, taskId, taskTitle, n, component, isCorrect, partial, answeredAt }` |
| `Readiness` | `{ status: 'on-track'\|'close'\|'behind'\|'insufficient-data', target, estimate, estimateSource: 'mock'\|'practice'\|'mixed'\|null, practiceEstimate, mockEstimate, trendPerWeek, projectedAtExam, daysToExam, examDate, gap, components: { id, estimatedScale, gap }[], weakest: Component\|null, messageEs }` |
| `WeeklySummary` | `{ weekStart, weekEnd, studiedDays, frozenDays, goalMetDays, xp, minutes, tasksCompleted, vocabReviews, errorReviews, firstAttempts: { count, accuracy }, components: { id, count, accuracy }[], stickers, badges: { id, name, tier }[], challenges: { completed, total }, previous: { xp, minutes, firstAttempts, accuracy } \| null, headlineEs }` |
| `WeeklyChallenge` | `{ weekStart, slot, kind, titleEs, descriptionEs, component: Component\|null, target, progress, xp, completedAt: number\|null }` |
| `Explanation` | `{ attemptId, questionId, model, cached, whyWrongEs, whyRightEs, tipEs, createdAt }` |
| `GenerationType` | `'rue.p1'\|'rue.p2'\|'rue.p3'\|'rue.p4'\|'rue.p5'` |
| `GeneratedTaskSummary` | `{ id, type, title, difficulty, topic, status, questionCount, createdAt, model, warnings, flagNote, progress: { sessions, completedSessions, bestScore, bestMax, lastAt } }` |
| `RecordingTranscript` | `{ text, lang, engine: 'web-speech'\|'manual', edited, confidence, wordCount, savedAt }` (`Recording.transcript`) |
| `SpeakingFeedbackRecord` | `{ id, taskId, recordingIds, transcripts: { recordingId, promptIndex, text, wordCount }[], feedback: SpeakingFeedback, model, createdAt }` |
| `SpeakingFeedback` | `{ scores: { grammarVocabulary, discourseManagement, interactiveCommunication, globalAchievement: { score, justificationEs } }, overallEs, strengthsEs, improvementsEs, corrections: { original, corrected, explanationEs, category }[], usefulLanguage: { phrase, whenEs }[], taskAchievementEs, transcriptCaveatEs }` |

### 2.11 Cliente: piezas compartidas

| Pieza | Contrato | Usan |
|---|---|---|
| `lib/speech/` | `git mv` desde `features/listening/` de `tts.js` (+ test), `prefs.js` y `useVoices.js`; en su sitio quedan reexportaciones de una línea (`export * from '../../lib/speech/tts.js'`) para que nada se rompa. Cambios con TDD: `buildQueue` añade `chunkIndex`; `onState` lo incluye; `play(queue, { from, to })`; un registro global hace que empezar cualquier reproductor pare al anterior. Nuevo `useSpeech()` → `{ supported, ready, available, speaking, speak(text, { voice?, rate? }): Promise<'ended'\|'stopped'\|'error'>, stop() }`, que limpia `*`, `**` y `___` y usa `readListeningPrefs()`. `index.js` lo reexporta todo. | CLI-LEARN (R12), CLI-STUDY (R2) |
| `lib/sound/` | `recipes.js` (`SOUND_NAMES` y recetas de R14), `engine.js` (`createSoundEngine({ AudioContextCtor })` → `{ supported, unlock(), play(name, { reduced }): boolean, close() }`), `useSound.js` (`useSound()` → `{ enabled, play(name) }`, que no suena si el perfil lo tiene apagado, la pestaña está oculta, las celebraciones están retenidas o hay una celebración en los últimos 1,5 s) y `index.js` con el `soundEngine` único. Tests con `AudioContext` falso. | CLI-SHELL (celebraciones y `unlock`), CLI-LEARN (respuestas) |
| `lib/celebrations/bus.js` | `celebrationBus.isHeld()` y `export const isCelebrationHeld = () => celebrationBus.isHeld()`. | `lib/sound`, CLI-SHELL |
| `lib/tour/targets.js` | `TOUR_TARGETS = { search: 'search', streak: 'streak', xp: 'xp', homePlan: 'home-plan', homeChallenges: 'home-challenges' }` y `tourAttr(id) => ({ 'data-tour': id })`. Los pasos del raíl usan los `data-nav` que ya existen. | CLI-SHELL, CLI-STUDY |
| `design/tokens.css` | `:root { --reading-scale: 1 }` y `:root[data-reading-size="s"] { --reading-scale: 0.889 }`, `…="l"` 1.111 y `…="xl"` 1.222. | CLI-SHELL, CLI-LEARN, CLI-STUDY |

Iconos: CLI-LEARN y CLI-STUDY usan solo nombres que ya existen en el sprite (`volume`, `replay`, `bulb`, `sparkles`, `shield-check`, `target`, `trophy`, `mic`, `message-check`, `trend-up`, `trend-down`, `flag`, `trash`, `calendar`, `chart`). Los nuevos (`bell`, `panel-left`) son solo del armazón y los dibuja CLI-SHELL.

### 2.12 Tests, aceptación y commits de CONTRACTS

**Aceptación** (Git Bash, en cada fusión):

```bash
git merge main && npm install                # sin cambios de dependencias
npm run lint                                 # 0 errores
npm run test:server                          # verde: migración, suites de contrato (SQLite y dobles), forma de PORT_METHODS
LEARNISH_SQLITE_DRIVER=node:sqlite npm run test:server -- test/adapters test/contracts
npm run test:client                          # verde, incluido lib/speech y lib/sound
npm run coverage -w client                   # src/lib ≥ 80/70
npm run build
npm run e2e                                  # los 15 E2E actuales siguen en verde
node server/scripts/validate-content.js --dir server/test/fixtures/content
git diff --name-only main...HEAD             # solo rutas de CONTRACTS
```

Además, una prueba manual que no toca `data/`: copiar `data/learnish.db` (si existe) a `test-results/v1-copy.db`, migrarla con un script desechable y comprobar `user_version = 2`, recuentos de intentos y XP iguales, y `last4` relleno.

**Commits** (unidades de trabajo, cada una en verde):

C-1 (cliente):
1. `feat(client): add the v2.1 api methods, query keys and typedefs`
2. `refactor(client): move the speech engine to lib/speech and add one-shot speech`
3. `feat(client): add the sound engine, tour targets and reading scale token`

C-2 (servidor):
4. `feat(db): add migration 002 for the v2.1 data model`
5. `feat(db): add streak freeze, weekly challenge, ai usage and generated task repositories`
6. `feat(db): extend attempt, content, speaking and secret repositories`
7. `feat(server): expose the v2.1 profile fields, ai settings and health`
8. `feat(server): return reading evidence once an answer is graded`
9. `chore(server): register the v2.1 ai service, routes and client stubs`

---

## 3. Reparto en paralelo

Normas comunes: las de ARCHITECTURE §13 (worktree propio, `git merge main` al empezar, propiedad estricta, informe final) y las convenciones de arriba. Skills: `work-unit-commits` para todos; `claude-api` (con la herramienta Skill) para SRV-AI; `playwright` para los tres de cliente. Cada agente de cliente usa su propio `LEARNISH_E2E_PORT`.

**E2E en la ola paralela.** Los E2E nuevos llevan la etiqueta `@v21`. Cada agente de cliente escribe los suyos y, en su worktree, ejecuta `npm run e2e -- e2e/<su spec> --grep-invert @v21` (lo existente no se rompe). Los `@v21` los ejecuta el orquestador cuando ya están integrados los servidores; si cuando un agente termina ya están en `main`, los ejecuta él.

### 3.1 Mapa de propiedad (ola paralela)

| Ruta | Dueño |
|---|---|
| `server/src/adapters/sqlite/migrations/**`, `server/src/ports/**`, `server/src/types.js`, `server/src/adapters/sqlite/index.js`, `server/src/adapters/sqlite/repositories/**`, `server/test/fakes/**`, `server/test/contracts/**`, `server/test/adapters/{migrate,sqlite.contracts}.test.js` | CONTRACTS (antes de la ola). En la ola: **nadie**; un fallo encontrado va en PETICIONES al orquestador, que lo arregla en `main` |
| `client/src/lib/api/**`, `client/src/lib/query/keys.js` | CONTRACTS antes; en la ola, **nadie** (congelados) |
| Todo lo demás de `server/src/**`, `server/scripts/**` y `server/test/**` (dominio, servicios, HTTP, `main.js`, `config.js`, `scheduler.js`, `adapters/keycipher/**`, `adapters/sqlite/{driver,backup}.js`, `content-schema/**` salvo `generation.js`, y sus tests), más `scripts/launch.mjs` y `LEARNISH.bat` | SRV-CORE |
| `server/src/services/{ai-study,practice,attempt-recorder,content,speaking}.js`, `server/src/http/routes/ai.js`, `server/src/adapters/anthropic/**`, `server/src/content-schema/generation.js`, `server/src/domain/{generation,explain}.js`, `server/test/services/{practice,speaking}.test.js`, `server/test/services/ai-*.test.js`, `server/test/http/ai-*.test.js`, `server/test/adapters/anthropic*.test.js`, `server/test/content/generation*.test.js` | SRV-AI |
| Ayudantes de test compartidos (`server/test/http/helpers.js`, `server/test/services/helpers.js`) | SRV-CORE; SRV-AI los usa sin cambiarlos y, si necesita otro, lo crea en su propio fichero |
| `client/index.html`, `client/public/**`, `client/scripts/**`, `client/src/app/**`, `client/src/design/**`, `client/src/lib/**` (salvo `api/` y `query/keys.js`), `client/src/features/{settings,sandbox,migration,search}/**`, `client/README.md`, `playwright.config.js`, `e2e/support/**`, `e2e/foundation.spec.js` | CLI-SHELL |
| `client/src/features/{practice,listening,writing,speaking,exams}/**`, `e2e/learn.spec.js` | CLI-LEARN |
| `client/src/features/{dashboard,plan,progress,review,flashcards,theory,achievements,generated}/**`, `e2e/study.spec.js` | CLI-STUDY |
| `content/tasks/rue/rue-p[1-7]-*` nuevos | Agentes de contenido (R17) |
| `package.json`, `package-lock.json`, `.claude/launch.json`, `content/review-ledger.json`, `server/src/content-schema/constants.js` (`VOLUMES`), merges | Orquestador |
| `docs/**` | Nadie |
| `app/**` | Nadie: **no tocar ni borrar** |

Lo que no aparece aquí sigue con su dueño de WORKPLAN §1 traducido así: BE → SRV-CORE, DB → CONTRACTS, FE-F → CLI-SHELL, FE-LEARN → CLI-LEARN, FE-STUDY → CLI-STUDY.

**Firmas congeladas.** CLI-SHELL puede mejorar el interior de `lib/speech`, `lib/sound` y `lib/tour`, pero no cambia sus firmas exportadas ni `lib/tour/targets.js`, porque CLI-LEARN y CLI-STUDY las usan en paralelo. Lo mismo vale para SRV-CORE con `GamificationService.apply` y el formato de `Rewards`, que SRV-AI usa desde la práctica.

### 3.2 SRV-CORE — servidor sin IA

**Objetivo.** Reglas, servicios y rutas de R4, R7, R8 (informe), R9, R11, R16, R20 (retos y búsqueda), el lanzador de R1 y el test de seguridad de todas las rutas con efectos.

**Lee.** Este documento: R1, R4, R7–R9, R11, R16, R20 y §2. ARCHITECTURE §3, §4.2, §6, §7, §9, §10 y §11.

**Depende de.** C-2 fusionada.

**Tareas.**
1. **R16:**
   - `adapters/keycipher/{dpapi,aes-gcm,index}.js` con TDD;
   - `PRAGMA secure_delete = ON` en `driver.js`;
   - `scrubBackupSecrets` en `backup.js`;
   - el orden de arranque de R16 en `main.js`;
   - los tests de bytes en disco.
2. **R4:** `scheduler.js` (`createDayTicker`) y su enganche en `main.js` (copia diaria y `settleStreak`).
3. **R1:** `findEdge`, `appWindowCommand`, `LEARNISH_OPEN`, mensajes, cabecera 2.1 y el test de `/manifest.webmanifest`.
4. **R11:** `domain/streak.js` (protectores) con TDD; `settleStreak`, ganar en `apply`, campos reales de `rewards` y `overview`; `progress.weekly` y su ruta.
5. **R20 retos:** `domain/challenges.js` con TDD; creación en la semana, completar en `apply` con XP y `challengesCompleted`; rutas `/api/challenges/*`.
6. **R20 búsqueda:** `domain/fuzzy.js` con TDD; corrección en `services/search.js` con caché por hash.
7. **R9:** `domain/readiness.js` con TDD; `progress.components`, `progress.answers` y `progress.readiness` con sus rutas.
8. **R7 y R8:** campos de `summary.mocks`; `attemptId` y `evidence` en `wrong[]` del informe.
9. **Seguridad:** `server/test/http/security-v21.test.js` registra un gancho `onRoute`, recoge todas las rutas `POST/PUT/PATCH/DELETE` y comprueba 403 sin `X-Learnish-Client` en cada una.

**Aceptación:**

```bash
git merge main && npm install
npm run lint
npm run test:server
npm run coverage -w server                   # domain ≥ 90/90, services ≥ 80/70
# puerto propio para no chocar con la app del usuario (5317)
LEARNISH_PORT=5391 LEARNISH_NO_BROWSER=1 LEARNISH_DATA_DIR=test-results/smoke npm start &
curl -s http://127.0.0.1:5391/api/health                       # lastBackupDay de hoy
curl -s http://127.0.0.1:5391/api/challenges/week              # 3 retos
curl -s "http://127.0.0.1:5391/api/search?q=condicinales"      # correctedQuery
git diff --name-only main...HEAD
```

**Commits:**
1. `feat(secrets): encrypt the anthropic key at rest with dpapi or aes-gcm`
2. `feat(server): scrub plaintext keys from old backups at startup`
3. `feat(server): take the daily backup while the app stays open`
4. `feat(launcher): open learnish in its own edge app window`
5. `feat(gamification): add earned streak freezes and the weekly summary`
6. `feat(gamification): add rule-based weekly challenges`
7. `feat(search): correct typos with the fts5 vocabulary`
8. `feat(progress): add component series, answer strip and readiness`
9. `feat(progress): add mock titles, partial scale and report evidence`
10. `test(http): cover every mutating route with the client header check`

### 3.3 SRV-AI — servidor de IA

**Objetivo.** R10, R18 y R19 en el servidor: puerto de IA, adaptador de Anthropic, servicio, rutas, topes, almacenamiento de ítems generados con su validación, transcripciones y el paso de los ítems generados por la práctica.

**Lee.** R10, R18, R19 y §2 de este documento; ARCHITECTURE §5 y §6.11. **Carga la skill `claude-api` antes de escribir el adaptador.**

**Depende de.** C-2 fusionada.

**Tareas.**
1. Funciones puras con TDD:
   - `content-schema/generation.js`: `toGenerationSchema(type)` y `GENERATION_RUBRICS`;
   - `domain/generation.js`: montaje del JSON de autor, limpieza de etiquetas y título, id `<slug>-ai-NNNN`;
   - `domain/explain.js`: contexto de `ExplainInput` por tipo de tarea, `responseKey` y `keyHash`.
2. `adapters/anthropic/`:
   - `explain-prompt.js`, `generate-prompt.js`, `speaking-prompt.js`, `schema.js` (`EXPLAIN_SCHEMA`, `SPEAKING_FEEDBACK_SCHEMA`);
   - en `client.js`, los tres métodos con la forma exacta de cada petición (R10, R18, R19), sistema cacheado, respaldo de servidor solo en Opus y uso con tokens de caché;
   - `testKey` con varios modelos;
   - `fake.js` con salidas fijas válidas: una explicación, un `rue.p2` que pase el validador y un feedback de Speaking.
3. `services/ai-study.js`: explicación (caché, tope, orden de errores), generación (topes, en curso, montaje, validación, reparación, proyección, id), lista, marcar y borrar, transcripción y feedback de Speaking. Todo con `aiUsage` y `expirePending` al empezar cada llamada.
4. Costura con la práctica:
   - `practice.js` y `attempt-recorder.js`: reglas de recuento de R18;
   - `content.js`: `getTask` con respaldo a `generated`, `origin` y meta;
   - `speaking.js`: `transcript` en la vista de la grabación.
5. `http/routes/ai.js` con todos los esquemas.

**Aceptación:**

```bash
git merge main && npm install
npm run lint
npm run test:server                          # incluye el adaptador con SDK inyectado: cero red
npm run coverage -w server
LEARNISH_PORT=5392 LEARNISH_AI_FAKE=1 LEARNISH_NO_BROWSER=1 LEARNISH_DATA_DIR=test-results/smoke-ai npm start &
curl -s -X POST -H "Content-Type: application/json" -H "X-Learnish-Client: 1" \
  -d '{"type":"rue.p2"}' http://127.0.0.1:5392/api/generated   # 201 con el id 'rue-p2-ai-0001'
git diff --name-only main...HEAD
```

**Commits:**
1. `feat(content-schema): derive structured output schemas from the content schemas`
2. `feat(ai): explain a wrong answer with claude haiku and cache it`
3. `feat(ai): generate validated practice tasks with claude`
4. `feat(practice): play generated tasks without counting them as first attempts`
5. `feat(speaking): store transcripts and review them with claude`
6. `feat(http): expose the ai study routes`

### 3.4 CLI-SHELL — armazón, diseño, lib y Ajustes

**Objetivo.** R0, R1 (cliente), R3 (ajuste, variable y clases globales), R5, R14 (motor y celebraciones), R15, R20 (visita guiada y búsqueda), barra superior de R11 y todos los Ajustes nuevos.

**Lee.** R0, R1, R3, R5, R11, R14, R15, R16 (Ajustes), R19 (Ajustes), R20 y §2.8–§2.11 de este documento; DESIGN.md §4.6, §6, §7.1 y §10.

**Depende de.** C-1 fusionada.

**Tareas.**
1. R0 (raíl, atajo, `theme-init`, View Transitions, `ShortcutsDialog` con `[`, `Shift+R` de Listening y `P` de las tarjetas).
2. R1: manifiesto, script de iconos, PNG e `index.html`.
3. R3 y R5:
   - preferencias `readingSize` y `contrast` en `lib/theme`, `ThemeProvider` y `theme-init.js`;
   - clases globales escaladas y tokens de contraste verificados;
   - SegmentedControl y `useReducedMotion`.
4. R14: afinado de `lib/sound`, `unlock` en el armazón, sonidos en `CelebrationProvider` y eventos nuevos `challenge` y `freeze` en el bus (`EVENT_ORDER = ['xp','sticker','badge','perfect','challenge','goal','streak','freeze','level-up']`).
5. R15: `lib/notify`, `ReminderBanner` y Ajustes.
6. R20: motor de la visita (`lib/tour`, `app/tour`), arranque desde `/welcome`, toast de novedades, «Repetir la visita guiada» y la línea de corrección en la paleta y en `/search`.
7. R11: `StreakChip` con protectores y toast de protector usado.
8. Ajustes:
   - Apariencia: tamaño del texto, contraste y sonidos;
   - Recordatorio;
   - Objetivo (escala);
   - Feedback con IA: tabla por función, almacenamiento de la clave, clave ilegible y consentimiento ampliado («Lo que pidas a la IA se envía a Anthropic: tus redacciones, las respuestas que quieras que te explique, las transcripciones de Speaking y las peticiones de ejercicios nuevos. No se envía nada más.»);
   - Transcripción de voz (R19);
   - Acerca de: última copia.
9. E2E `@v21` en `foundation.spec.js`: raíl plegado tras recargar; manifiesto e iconos; tamaño de texto sin parpadeo; contraste; recordatorio con `page.clock`; visita guiada; búsqueda con errata.

**Aceptación:**

```bash
git merge main && npm install
npm run lint
npm run test:client
npm run coverage -w client                   # src/lib ≥ 80/70
npm run build
rg -n "fonts.googleapis|fonts.gstatic|unpkg|jsdelivr|cdnjs" client/dist   # sin resultados
npm run e2e -- e2e/foundation.spec.js --grep-invert @v21
git diff --name-only main...HEAD
```

**Commits:**
1. `feat(shell): collapse the rail with a button and the [ shortcut`
2. `feat(client): make learnish installable with a manifest and icons`
3. `feat(settings): add reading text size and high contrast`
4. `fix(a11y): keep a tab stop in empty segmented controls and guard reduced motion`
5. `feat(client): play optional synthesized sounds for celebrations`
6. `feat(shell): remind me to study with notifications or a banner`
7. `feat(shell): add the guided tour and the typo hint in search`
8. `feat(settings): show ai usage per feature, key storage and speech consent`
9. `test(e2e): cover the v2.1 shell flows`

### 3.5 CLI-LEARN — práctica, Listening, Writing, Speaking y simulacros

**Objetivo.** R6, R8 (pintado), R10 (UI), R12, R13, R18 (reproductor), R19 (UI), los sonidos de respuesta de R14 y la escala de lectura de R3 en sus estilos.

**Lee.** R3, R6, R8, R10, R12–R14, R18 y R19 de este documento, más §2.8–§2.11; DESIGN.md §7.4 y §8.4.

**Depende de.** C-1 fusionada.

**Tareas.**
1. R8: `evidence.js` (TDD) y el subrayado en `ReadingBody`; la cita en el informe.
2. R10: botón y estados en `Feedback`, `SingleQuestion` e informe.
3. R12: `AudioPlayer` (repetir frase, continuar), `Transcript` con resaltado y `Shift+R`.
4. R13: hoja en `ClozeBody` y `GappedBody`.
5. R18: píldora en el reproductor, mensaje sin cromo y enlace desde `/practice`.
6. R19: `recognition.js` (TDD), diálogo de consentimiento, editor de transcripción, modo manual, petición y panel de feedback, historial por tarea.
7. R6: `HistoryPage`, `ScoreTimeline` y sus enlaces.
8. R14: `useSound` en acierto, parcial y fallo (nunca en el simulacro).
9. R3: `var(--reading-scale)` en sus CSS de textos largos.
10. Opcional al final: cambiar los imports a `lib/speech` y borrar las reexportaciones de `features/listening/`.
11. E2E `@v21` en `learn.spec.js`: evidencia en Part 5; explicación con IA simulada; hoja a 375 px; Speaking con transcripción manual y feedback simulado; historial de Writing.

**Aceptación:**

```bash
git merge main && npm install
npm run lint
npm run test:client
npm run build
npm run e2e -- e2e/learn.spec.js --grep-invert @v21
git diff --name-only main...HEAD
```

**Commits:**
1. `feat(practice): underline the reading evidence after grading`
2. `feat(practice): ask claude to explain a wrong answer`
3. `feat(listening): highlight the spoken sentence and repeat it`
4. `feat(practice): answer cloze gaps in a bottom sheet on mobile`
5. `feat(practice): mark generated tasks in the player`
6. `feat(speaking): transcribe takes and request ai feedback`
7. `feat(writing): add the submission history with score evolution`
8. `feat(practice): play answer sounds and scale reading text`
9. `test(e2e): cover the v2.1 learning flows`

### 3.6 CLI-STUDY — Inicio, progreso, repaso, vocabulario, teoría, logros y generados

**Objetivo.** R2, R7, R9 (UI), R11 (Inicio), R18 (páginas de generación), R20 (retos y marcas de la visita) y la escala de lectura de R3 en teoría y tarjetas.

**Lee.** R2, R3, R7, R9, R11, R18 y R20 de este documento, más §2.8–§2.11; DESIGN.md §7.2, §8.1 y §8.8.

**Depende de.** C-1 fusionada.

**Tareas.**
1. R2: `pronunciationText` (TDD), botones en tarjetas y teoría, tecla `P`.
2. R7: `MockTrend`.
3. R9: `SkillSmallMultiples`, `AnswerStrip` y `ReadinessCard` en Progreso; `ReadinessChip` en Inicio.
4. R11: días protegidos y línea de protectores en `GoalCard`; `WeeklySummaryCard` con `weeklySeenWeek`.
5. R20: `ChallengesCard` en Inicio y la sección de retos en Logros; `data-tour` con `TOUR_TARGETS`.
6. R18: `features/generated/` (lista, formulario y estados) con rutas en `routes.js`.
7. R3: `var(--reading-scale)` en los ejemplos de teoría y de las tarjetas.
8. E2E `@v21` en `study.spec.js`: botón de pronunciación; Progreso con paneles, tira e indicador; 3 retos en Inicio y en Logros; generar con IA simulada, jugar el ítem, comprobar que Progreso no cambia y borrarlo.

**Aceptación:**

```bash
git merge main && npm install
npm run lint
npm run test:client
npm run build
npm run e2e -- e2e/study.spec.js --grep-invert @v21
git diff --name-only main...HEAD
```

**Commits:**
1. `feat(flashcards): pronounce words and examples`
2. `feat(theory): pronounce the english examples`
3. `feat(progress): add skill small multiples, answer strip and readiness`
4. `feat(progress): chart the estimated scale across mock exams`
5. `feat(dashboard): show streak freezes, weekly summary and challenges`
6. `feat(achievements): list the weekly challenges history`
7. `feat(generated): generate, list, flag and delete ai practice tasks`
8. `test(e2e): cover the v2.1 study flows`

### 3.7 Contenido (R17)

Los agentes de contenido ya trabajan con las normas de WORKPLAN §4–§5 (`--partial`, `content-dir.test.js`, ids fijos). No dependen de CONTRACTS: solo añaden JSON. Se fusionan en cuanto pasen `npm run validate:content` y, al estar todo, el orquestador ejecuta CONTENT-REVIEW por lotes, sube `VOLUMES` y actualiza el registro de revisión.

---

## 4. Integración, E2E y riesgos

### 4.1 Orden de integración

| Paso | Rama | Por qué en este orden | Después de fusionar |
|---|---|---|---|
| 1 | `agent/v21-contracts-client` | Desbloquea la ola de cliente. | `npm run check` y `npm run e2e` |
| 2 | `agent/v21-contracts-server` | Desbloquea la ola de servidor. | ídem y migración probada en una copia de `data/learnish.db` |
| 3 | `agent/v21-srv-core` | Cambia el arranque (`main.js`), el cifrado y `apply()`; lo demás se apoya en eso. | `npm run check`; arranque real con una base v1 copiada: clave cifrada y copias limpias |
| 4 | `agent/v21-srv-ai` | Necesita el `apply()` con retos para sus tests de práctica de ítems generados. | `npm run check`; humo con `LEARNISH_AI_FAKE=1` |
| 5 | `agent/v21-cli-shell` | Ajustes y armazón que usan las otras dos de cliente (toasts, sonidos, visita). | `npm run check`; `e2e/foundation.spec.js` completo |
| 6 | `agent/v21-cli-study` | Páginas de generados antes que el enlace del reproductor. | `npm run check`; `e2e/study.spec.js` completo |
| 7 | `agent/v21-cli-learn` | La más grande; al final, con todo lo demás en `main`. | `npm run check`; `e2e/learn.spec.js` completo |
| 8 | contenido R17 (cuando llegue) | Sin dependencias. | `npm run validate:content -- --strict`, revisión y `VOLUMES` |
| 9 | — | Cierre | `npm run check`, `npm run coverage`, `npm run e2e`, `LEARNISH_SQLITE_DRIVER=node:sqlite npm run test:server`, doble clic en `LEARNISH.bat` (ventana de Edge, migración real con copia previa), revisión doble ciega con `judgment-day` sobre `16c80ce..main` |

Conflictos: si una fusión choca, el fichero tiene un único dueño (§3.1) y el arreglo lo hace él. Un cambio que hiciera falta en un fichero de CONTRACTS lo aplica el orquestador en `main` con su test, y los agentes en curso hacen `git merge main`.

### 4.2 E2E nuevos (`@v21`)

| Spec | Test | Requisitos | Dueño |
|---|---|---|---|
| `foundation.spec.js` | raíl plegado con botón y `[`, sigue plegado tras recargar | R0 | CLI-SHELL |
| `foundation.spec.js` | `/manifest.webmanifest` e iconos responden 200 y el `<link rel="manifest">` existe | R1 | CLI-SHELL |
| `foundation.spec.js` | «Muy grande» pone `data-reading-size="xl"` antes de montar React tras recargar (comprobado en `domcontentloaded`) | R3 | CLI-SHELL |
| `foundation.spec.js` | «Contraste alto» pone `data-contrast="more"` y persiste | R5 | CLI-SHELL |
| `foundation.spec.js` | recordatorio: `page.clock` después de la hora, objetivo sin cumplir → aviso una vez; «Ahora no» lo oculta | R15 | CLI-SHELL |
| `foundation.spec.js` | visita guiada desde Ajustes: siguiente, Esc y `tourDone` guardado | R20 | CLI-SHELL |
| `foundation.spec.js` | Ctrl K con «condicinales» abre la ficha y muestra la corrección | R20 | CLI-SHELL |
| `learn.spec.js` | Part 5 de fixtures: sin subrayado antes, evidencia subrayada al corregir | R8 | CLI-LEARN |
| `learn.spec.js` | fallo → «Explícame este error» con IA simulada → tres apartados; segunda vez desde caché | R10 | CLI-LEARN |
| `learn.spec.js` | a 375 px, tocar un hueco de Part 1 abre la hoja y se responde desde ella | R13 | CLI-LEARN |
| `learn.spec.js` | Speaking sin reconocimiento: transcripción manual, feedback simulado con la fila «Pronunciation: no se evalúa» | R19 | CLI-LEARN |
| `learn.spec.js` | dos entregas de Writing → historial con dos puntos | R6 | CLI-LEARN |
| `study.spec.js` | tarjeta con botón de pronunciación accesible (sin comprobar el audio) | R2 | CLI-STUDY |
| `study.spec.js` | Progreso con 5 paneles, la tira y el indicador «Estimación orientativa» | R7, R9 | CLI-STUDY |
| `study.spec.js` | Inicio con 3 retos; Logros con la sección de retos | R20 | CLI-STUDY |
| `study.spec.js` | generar `rue.p2` (IA simulada), jugarlo sin cromo, Progreso igual, borrarlo | R18 | CLI-STUDY |

R4, R11, R12, R14 y R16 se cubren con tests de servidor y de componente: dependen del reloj, del audio o del sistema de ficheros, que el E2E no controla bien. R11 se comprueba además en la prueba manual de cierre.

### 4.3 Riesgos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| CONTRACTS es grande y está en el camino crítico | Retrasa la ola | Dos fusiones (cliente antes); capa de datos mecánica y totalmente especificada en §2.2–§2.3. |
| DPAPI bloqueado (directivas de PowerShell, modo de lenguaje restringido, antivirus) | Sin cifrado del sistema | Autoprueba al arrancar y caída a AES-GCM con aviso; nunca se queda en claro. |
| Clave cifrada ilegible (otro usuario de Windows, falta `secret.key`) | IA sin clave | `readable = false` y aviso en Ajustes para volver a pegarla. |
| La copia `pre-migration-v1` contiene la clave en claro | Fuga en copias | `scrubBackupSecrets` en cada arranque, con un test de bytes. |
| Claves erróneas en ítems generados | Aprendizaje equivocado | Fuera de estadísticas, etiqueta «sin revisar», marcar y borrar, «La mía también vale», validador y autocomprobación en el prompt. |
| La salida estructurada no admite recuentos ni rangos | Borradores inválidos | Validador completo después y una reparación automática; mensaje con los problemas. |
| Gasto de IA | Factura inesperada | Topes por función (peor caso diario ≈ 8 US$ con todo agotado, reparaciones de generación incluidas), Haiku para explicaciones, caché de explicaciones, `max_tokens` y esfuerzo fijados, coste del día en Ajustes. |
| Rechazos de seguridad en Haiku (sin respaldo en servidor) | Explicación fallida | Contenido educativo, rara vez afectado; `AI_REFUSED` con mensaje claro. |
| SpeechRecognition depende de un servicio en línea del navegador | Privacidad y disponibilidad | Consentimiento propio, explicación clara, modo manual y nada de audio hacia otros sitios. |
| Notificaciones silenciadas (asistente de concentración de Windows) o temporizadores frenados en segundo plano | Recordatorio tardío o ausente | Aviso en la app al volver; retraso de como mucho 1 min. |
| `--app` usa el perfil por defecto de Edge; cambiar `LEARNISH_PORT` crea otro origen | Datos de `localStorage` o la app instalada apuntan a otro puerto | Documentado; las preferencias importantes viven en el perfil del servidor. |
| `fts5vocab` o `VACUUM INTO` con `better-sqlite3` | Fallo con el driver opcional | Suites de contrato con los dos drivers; hoy se usa `node:sqlite` (3.53). |
| Números del álbum que se desplazan con R17 | Confusión menor | Ya aceptado en ARCHITECTURE §6.14; nada guarda números. |
| La visita guiada tapa elementos | E2E o uso bloqueados | Arranque automático solo desde `/welcome`; para quien ya usaba la app, un toast no bloqueante. |
| Variable `LEARNISH_AI_FAKE` en código de producción | Respuestas falsas en uso real | Solo por variable; el lanzador nunca la pone; aviso en consola y `aiFake` en `/api/health`. |
| View Transitions o `prefers-contrast` no disponibles | Sin animación o sin contraste automático | Cambio instantáneo y opción manual de contraste. |
| Sonidos antes de un gesto | Error de reproducción automática | `unlock()` en el primer gesto; antes, silencio. |
| Agentes que necesitan un fichero ajeno | Conflictos | Propiedad estricta; PETICIONES al orquestador. |

### 4.4 Lista de cierre

- [ ] `npm run check`, `npm run coverage` y `npm run e2e` (incluidos los `@v21`) en verde en `main`.
- [ ] `LEARNISH_SQLITE_DRIVER=node:sqlite npm run test:server` en verde.
- [ ] Doble clic en `LEARNISH.bat` con la base real: copia `pre-migration-v1-…`, migración a la versión 2, clave cifrada, ninguna aparición de `sk-ant-` en `data/`, ventana de Edge sin barra de direcciones.
- [ ] Prueba manual de IA con la clave real: una explicación, una generación y un feedback de Speaking. El coste aparece en Ajustes.
- [ ] Prueba manual de micrófono y transcripción en Edge.
- [ ] `npm run validate:content -- --strict` con los volúmenes subidos.
- [ ] Versión `2.1.0` en el `package.json` raíz (orquestador; `APP_VERSION` ya la tiene).
- [ ] Revisión doble ciega aprobada; arreglos por su dueño.
- [ ] Informe final breve para el usuario (qué hay, qué es estimación, límites y costes) y `mem_session_summary`.
