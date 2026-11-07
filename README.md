# Learnish · tu entrenador del Cambridge B2 First

App personal para preparar el B2 First en tu PC. Incluye:

- práctica de las cuatro pruebas con contenido original revisado;
- dos simulacros completos con nota estimada en la escala Cambridge;
- repaso de errores con repetición espaciada, vocabulario y teoría;
- gamificación con XP, niveles, insignias y un álbum de cromos.

Funciona sin internet. Solo necesitan conexión las funciones opcionales con IA y, si las activas, la transcripción de Speaking.

## Novedades de la 2.1

- **Ventana propia:** `LEARNISH.bat` abre Learnish en una ventana de Edge sin barra de direcciones, y se puede instalar como aplicación.
- **Menú plegable:** botón del menú o tecla `[` (desde 1280 px de ancho).
- **Pronunciación:** altavoz en las tarjetas de vocabulario y en los ejemplos de teoría.
- **Tamaño del texto en inglés:** pequeño, normal, grande o muy grande, en Ajustes.
- **Accesibilidad:** modo de contraste alto, además del automático de Windows.
- **Copia diaria con la app abierta:** también se hace al cambiar de día sin reiniciar.
- **Writing:** historial de entregas por tarea con la evolución de la nota.
- **Simulacros:** gráfica de tu nota estimada en la escala Cambridge.
- **Reading:** tras corregir Part 5 y Part 7, se subraya la frase que justifica la respuesta.
- **Progreso en el tiempo:** acierto semanal por los cinco componentes, tira de respuestas y la estimación «¿Llegas al B2?».
- **«Explícame este error»:** explicación breve con IA tras fallar una pregunta.
- **Racha:** protectores (1 cada 7 días, hasta 2) y resumen de la semana anterior en Inicio.
- **Listening:** la frase que suena se resalta, y «Repetir frase» la repite.
- **Móvil:** los huecos del cloze se responden en una hoja inferior.
- **Sonidos:** opcionales, apagados por defecto.
- **Recordatorio de estudio:** a la hora que elijas, si no has cumplido el objetivo del día.
- **Clave de la IA cifrada** en el disco.
- **35 tareas nuevas de Reading & Use of English:** ahora hay 8 por parte.
- **Ejercicios generados con IA:** sin revisar y fuera de tus estadísticas.
- **Speaking:** transcripción de lo que dices y feedback con IA; la pronunciación no se evalúa.
- **Visita guiada, retos semanales y búsqueda que tolera erratas.**

## Arranque rápido

1. Haz doble clic en **`LEARNISH.bat`**. Necesita Node.js 22.12 o superior.
2. La primera vez instala lo necesario y prepara la app, y tarda unos minutos. Después se abre Learnish en su propia ventana de Edge, en `http://127.0.0.1:5317`. Si no hay Edge, se abre en tu navegador.
3. Completa la bienvenida: nombre, fecha del examen y objetivo diario.
4. Deja abierta la ventana negra mientras estudias y ciérrala cuando termines. Tu progreso se guarda solo.

## Detalles

| Tema | Cómo funciona |
|---|---|
| Tus datos | En `data/`: base SQLite, grabaciones de Speaking, copias diarias (7 días, en `data/backups`) y logs. No entra en git. |
| IA opcional | Todo lo que usa IA es opcional y necesita tu clave de Anthropic y tu consentimiento (más abajo). |
| Voz de Listening | Usa la voz del navegador. En Ajustes puedes elegir una británica (Hazel, Susan, George en Windows). |
| Abrir en el navegador | Para usar tu navegador en vez de la ventana de Edge: `set LEARNISH_OPEN=browser` y después `LEARNISH.bat`. |
| Otro puerto | Si el 5317 está ocupado: `set LEARNISH_PORT=5320` y después `LEARNISH.bat`. Otro puerto es otro origen para el navegador: los ajustes locales de ventana (menú plegado, avisos ya vistos) no se trasladan; el perfil y el progreso sí, porque viven en `data/`. |
| Progreso de la v1 | Al primer arranque se importa el progreso de la versión antigua si existe: días de estudio, fecha de examen y borrador. |

## IA, costes y privacidad

La IA es opcional: sin clave, todo lo demás funciona igual. Se activa en **Ajustes → Feedback con IA**, pegando tu clave de Anthropic y aceptando el envío.

| Función | Modelo | Tope al día | Coste por uso |
|---|---|---|---|
| Corrección de Writing | Claude Opus 5.5 | 20 | 0,07–0,17 US$ |
| Explicación de errores | Claude Haiku 5.5 | 30 | menos de 0,01 US$ |
| Ejercicios generados | Claude Opus 5.5 | 5 | 0,05–0,30 US$ |
| Feedback de Speaking | Claude Opus 5.5 | 10 | 0,05–0,15 US$ |

- **Coste máximo:** con todos los topes agotados, el peor día ronda los 8 US$. Lo normal es mucho menos.
- **Gasto estimado:** Ajustes muestra «Gasto estimado hoy». Es una estimación; la cifra real está en tu cuenta de Anthropic.
- **Qué se envía:** solo lo que pides a la IA (tus redacciones, la pregunta y tu respuesta, las transcripciones de Speaking y tus peticiones de ejercicios), y solo con el interruptor de consentimiento activado.
- **Transcripción de voz:** usa el servicio de reconocimiento en línea del navegador (Microsoft en Edge, Google en Chrome), solo tras aceptar su propio aviso. Learnish no envía el audio a ningún otro sitio y guarda solo el texto.
- **Tu clave:** se cifra con Windows (DPAPI, ligada a tu usuario de Windows). Si DPAPI no está disponible, usa AES-256-GCM con la clave local `data/secret.key`. Nunca vuelve al navegador.
- **Al actualizar:** en el primer arranque se quitan las copias de la clave en claro de las copias de seguridad antiguas. Restaurar una copia anterior a la 2.1 obliga a pegar la clave otra vez.
- **Cambiar de PC o de usuario:** si usas AES, `data/secret.key` debe ir junto a la base de datos. Si copias la base sin ese fichero, o a otro usuario de Windows, Ajustes te pedirá pegar la clave otra vez.

## Para desarrollar

| Comando | Para qué |
|---|---|
| `npm run dev` | API en 5317 y Vite en 5173, con recarga en caliente |
| `npm test` | Tests de servidor y cliente (Vitest) |
| `npm run e2e` | Tests de extremo a extremo con Playwright y el Edge del sistema |
| `npm run validate:content -- --strict` | Valida todo el contenido |
| `npm run check` | Lint, contenido, tests y build |

## Estructura

| Carpeta | Qué hay |
|---|---|
| `client/` | React 19 + Vite, con el diseño «El álbum» |
| `server/` | Fastify + SQLite, con arquitectura hexagonal (dominio, servicios, puertos y adaptadores) |
| `content/` | Tareas, teoría, vocabulario y simulacros en JSON. Todo está revisado; el registro de revisión está en `content/review-ledger.json`. |
| `docs/` | Auditoría, arquitectura, diseño, plan de trabajo e informe final |
| `scripts/launch.mjs`, `LEARNISH.bat` | El lanzador |

## Siguiente paso

Lee [`docs/INFORME-FINAL.md`](docs/INFORME-FINAL.md): qué se construyó, cómo se verificó y qué queda pendiente.
