# LEARNISH v2: sistema de diseño

Identidad, color, tipografía, movimiento, componentes y pantallas de Learnish v2. Es la fuente de verdad visual: lo que no esté aquí ni en la vista previa no está decidido. Arquitectura, datos, reglas de XP, niveles e insignias y API viven en `docs/plan/ARCHITECTURE.md`; este documento las usa tal cual y no las redefine.

> **Vista previa (estrella polar):** `docs/plan/design-preview.html`. Ábrela en el navegador; admite `?theme=light|dark|system` y `?motion=reduce`. Muestra tokens, componentes y tres pantallas (Inicio, pregunta de Part 1 con corrección, subida de nivel con confeti). Sus datos son de ejemplo y ya siguen ARCHITECTURE.md: curva de niveles, objetivo de 50 XP, 10 XP por acierto, numeración del álbum e insignias reales.

## Decisiones en 30 segundos

| Área | Decisión |
|---|---|
| Concepto | **El álbum.** Cada tipo de tarea es una página; cada tarea, mini-test o simulacro terminado es un cromo numerado. La interfaz es tinta sobre papel y el color se gana. |
| Nombre | **Learnish**, wordmark `learnish` en minúsculas. Marca: cromo dorado con «B2». |
| Tipografía | **Archivo Variable** para el español (interfaz, titulares, números; ancho 62–125 %). **Literata Variable** para el inglés del examen. |
| Color | Raíl azul tinta `#07277D`, papel `#FFFFFF`, tinta `#15172E`. Cinco colores de componente, siempre con su forma. Oro de XP `#F2B100`. Láminas bronce, plata, oro y holo. |
| Firma | **Pegar el cromo**: lo que ganas vuela a su hueco numerado y se pega con un rebote leve. |
| Movimiento | Uso diario: 120–320 ms y discreto. Hitos: coreografía (subida de nivel, 1,6 s). Confeti de «recortes del sobre» con límites. Acciones de teclado: sin animación. |
| Pantallas | Superficie de trabajo: navegación y controles estándar. El mundo del álbum aporta tipo, paleta, densidad y la firma; nunca la maquetación. |

## Ruta rápida para implementar

1. Instala las librerías de §11 (ya fijadas en ARCHITECTURE.md §2.3).
2. Copia los bloques CSS de §2.4, §3.2, §4 y §6.2 en `client/src/design/tokens.css` y `global.css` sin cambiar nombres ni valores.
3. Dibuja el sprite de §5.1, las cinco formas de §5.2 y los pictogramas de escena de §5.5.
4. Construye las primitivas de §7 en este orden: Button, Field, Chip y Pill, Progress, Sticker y Slot, Option, Gap, Navigator, Toast, Dialog.
5. Monta el armazón (§4.6) y después cada pantalla de §8.
6. Pasa la lista de §13 antes de dar una pantalla por terminada.

---

## 1. Concepto e identidad

### 1.1 La idea: el álbum

Prepararse el B2 First son meses de práctica sin una meta visible a corto plazo. Learnish lo convierte en un álbum de cromos, un ritual que cualquiera que haya crecido en España conoce: llenar huecos numerados, ver qué falta, enseñar la página completa.

- **Páginas**: una por tipo de tarea, en el orden de ARCHITECTURE.md §6.14 (Reading and Use of English Part 1 a 7, Listening 1 a 4, Writing 1 y 2, Speaking 1 a 4, Teoría, Simulacros). Las 25 insignias tienen página propia.
- **Cromo**: se consigue al terminar una tarea por primera vez y muestra la mejor nota (`7/8`). Número de tres cifras (`002`), estable mientras no cambie el contenido.
- **Hueco**: disco con el número y trazo discontinuo. No es un fracaso: es lo siguiente que toca.

El álbum trae la gamificación pedida (XP, niveles, insignias, celebraciones) sin mascotas ni dibujos infantiles. Es un objeto de coleccionista, no un juego de niños.

### 1.2 Cómo se cumple «más editorial y moderna»

El álbum presta su sistema (números, huecos, cromos, el gesto de pegar) pero no su estética de quiosco.

| Del álbum de cromos | En Learnish |
|---|---|
| Páginas satinadas a todo color | Páginas blancas, rejilla de 12 columnas, márgenes amplios, titulares grandes y condensados |
| Cromo con foto y nombre del jugador | Cromo con cara del color del componente, su forma, número en disco y banda blanca con el título |
| Cromos «brillo» | Lámina metálica solo en insignias y niveles |
| Abrir el sobre | Al celebrar, el confeti son recortes del sobre: tiras de lámina, minicromos y puntos |
| «La tengo / me falta» | Cromo pegado frente a hueco numerado |

Lo editorial está en la tipografía y el orden: un titular por pantalla que dice algo («Faltan 128 días.»), el inglés del examen compuesto como un artículo de revista, números protagonistas y separación por espacio y filetes en lugar de cajas.

### 1.3 Nombre y wordmark

- **Nombre**: Learnish. En los textos de la interfaz, «Learnish». Los nombres de fichero se quedan como están (`LEARNISH.bat`).
- **Por qué**: «-ish» es el sufijo de los idiomas (English, Spanish) y también significa «más o menos». No hace falta ser perfecto; hace falta seguir. Tampoco imita la marca Cambridge: nada de sus logotipos ni de sus colores.
- **Wordmark**: `learnish` en Archivo, ancho 75 %, peso 800, tracking −0,025 em. Blanco sobre el raíl, tinta sobre papel.
- **Marca**: cromo troquelado de 30 × 30 px, radio 9, lámina dorada (`--foil-gold`), borde blanco de 2 px, girado −6°, con «B2» en Archivo 62 %, 900, color `#15172E`. Va en el raíl, en la barra superior de móvil, como favicon SVG y en la pantalla de carga. Con el raíl compacto solo se ve la marca.
- **No**: colorear «ish» aparte, contornear la marca, usar logotipos de Cambridge.

### 1.4 Qué la hace distinta y qué rechaza

Distinta por cuatro decisiones que un producto vecino no puede copiar sin copiar el concepto:

1. El temario entero se lee como un álbum numerado: 93 cromos y 25 insignias.
2. Tipografía bilingüe: el español habla en Archivo y el inglés del examen en Literata. Siempre se sabe qué es examen y qué es la app.
3. Color en cuarentena: la página es tinta sobre papel; el color aparece cuando hay algo que ganar o que medir.
4. Celebraciones del mundo del álbum: el cromo que se pega, el barrido de lámina, los recortes del sobre.

Rechaza el panel de e-learning con tarjetas teal, coral y amarillo e ilustración plana (la v1); la gamificación de dibujos animados (mascota, botones gruesos en 3D, verde chillón); el «editorial» por defecto de fondo crema, serifa de alto contraste y terracota; el modo oscuro de neón gamer.

### 1.5 La firma: pegar el cromo

Cuando ganas algo, el cromo viaja a su hueco y se pega: aparece grande, se sostiene un instante, vuela a su sitio con un rebote leve y el trazo discontinuo del hueco se desvanece. Se usa en resultados de una tarea, mini-test aprobado, simulacro completado, insignia desbloqueada y subida de nivel (versión dorada). El raíl repite la idea en pequeño: el elemento activo es un cromo blanco que se desplaza. Movimiento en §6.3.

### 1.6 Principios

1. **Tinta sobre papel, color ganado.** Neutros en la página; color solo para componentes, XP, estados y láminas.
2. **El examen manda.** Los formatos reproducen el examen real y el contenido en inglés parece contenido de examen.
3. **Forma y nombre, nunca solo color.** Cada componente tiene forma; cada estado, icono y texto.
4. **Celebrar en proporción.** Lo rutinario se confirma; los hitos se celebran.
5. **Los números se leen y navegan.** Cromos con número; `#052` en la búsqueda salta a ese cromo.
6. **El tiempo a la vista.** Cada tarea dice sus minutos, alineados a la derecha.

Cómo se eligió esta dirección y qué alternativas se descartaron: Apéndice A.

---

## 2. Tipografía

### 2.1 Familias y paquetes

| Uso | Familia | Paquete | Import en `design/fonts.js` | Ejes y pesos usados |
|---|---|---|---|---|
| Español: interfaz, titulares, números | Archivo Variable | `@fontsource-variable/archivo@5.3.0` | `import '@fontsource-variable/archivo/wdth.css'` | `wght` 400–900 y `wdth` 62–125 %. Pesos 400, 450, 500, 600, 650, 700, 800, 850, 900. Anchos 62, 75 y 100 %. |
| Inglés del examen | Literata Variable | `@fontsource-variable/literata@5.3.0` | `import '@fontsource-variable/literata/opsz.css'` y `.../opsz-italic.css` | `wght` 400, 500, 600; `opsz` automático; cursiva. |
| Código (solo Pruebas) | monoespaciada del sistema | ninguno | ninguno | `ui-monospace, "Cascadia Code", Consolas, monospace` |

Comprobado en el registro: `wdth.css` declara `font-family: 'Archivo Variable'`, `font-weight: 100 900` y `font-stretch: 62% 125%`; `opsz.css` declara `'Literata Variable'`, `font-weight: 200 900`. El CSS de Fontsource incluye `latin-ext`, necesario para los símbolos fonéticos (/rɪˈlʌktənt/). Se elimina el enlace a Google Fonts de la v1 (auditoría PERF-02).

### 2.2 Escala

Escala fija en píxeles (no fluida). Archivo cambia de voz con el eje de anchura: 62 % para cifras protagonistas, 75 % para titulares, 100 % para leer.

| Token | Tamaño / interlínea | Familia, ancho, peso | Tracking | Uso |
|---|---|---|---|---|
| `t-mega` | 128/112 (móvil 96/84) | Archivo 62 %, 900, cifras tabulares | −0,02 em | número de nivel en la subida de nivel |
| `t-display` | 72/68 | Archivo 62 %, 900, tabulares | −0,015 em | nota estimada del simulacro, puntuación de resultados |
| `t-h1` | 64/60 (móvil 44/44) | Archivo 75 %, 800 | −0,025 em | titular de Inicio y de pantallas de resultado |
| `t-h2` | 34/38 (móvil 28/32) | Archivo 75 %, 800 | −0,015 em | título de página |
| `t-h3` | 21/26 | Archivo 100 %, 700 | −0,005 em | título de sección |
| `t-h4` | 17/22 | Archivo 100 %, 700 | 0 | título de panel |
| `t-lead` | 21/30 (móvil 18/26) | Archivo 100 %, 450 | 0 | entradilla bajo el titular |
| `t-body` | 15/22 | Archivo 100 %, 400 | 0 | texto de interfaz |
| `t-body-strong` | 15/22 | Archivo 100 %, 650 | 0 | botones, títulos de fila |
| `t-small` | 13/18 | Archivo 100 %, 500 | 0 | metadatos |
| `t-caption` | 12/16 | Archivo 100 %, 600 | 0,01 em | ejes de gráficos, etiquetas de especificación |
| `t-num-xl` | 52/44 | Archivo 62 %, 900, tabulares | −0,01 em | cifras de panel (objetivo, punto débil, álbum) |
| `t-num` | 17/22 | Archivo 75 %, 800, tabulares | 0 | XP, racha, temporizador |
| `t-disc` | 11/12 | Archivo 75 %, 800, tabulares | 0,03 em | disco de número de cromo (mínimo absoluto: 11 px) |
| `t-en-title` | 30/36 | Literata 600 | −0,01 em | titular del texto de examen, palabra de ficha |
| `t-en-body` | 18/32 | Literata 400 | 0 | textos de Reading, transcripciones, modelos de Writing |
| `t-en-cloze` | 18/34 | Literata 400 | 0 | textos con huecos en línea (interlínea extra para el hueco) |
| `t-en-stem` | 19/28 | Literata 500 | 0 | enunciados de pregunta |
| `t-en-option` | 18/24 | Literata 400 | 0 | opciones |
| `t-en-example` | 19/30 | Literata 400 cursiva | 0 | ejemplos de gramática (la estructura, en redonda 600) |
| `t-en-word` | 44/48 | Literata 600 | −0,01 em | palabra en la tarjeta de vocabulario |
| `t-en-rubric` | 15/22 | Literata 400 cursiva | 0 | instrucciones oficiales en inglés |

Campos de texto: 16 px como mínimo (evita el zoom de iOS).

### 2.3 Reglas de uso

- **Idioma = familia.** Español en Archivo. Inglés del examen (textos, enunciados, opciones, ejemplos, palabras, transcripciones, redacciones) en Literata, siempre dentro de un elemento con `lang="en"`. Los nombres de papers, partes y tipos de tarea son etiquetas de interfaz: van en Archivo y en su forma oficial inglesa («Reading and Use of English», «Part 4», «Key word transformation»).
- **Sin mayúsculas sostenidas en etiquetas.** Todo en minúscula inicial. Única excepción: las mayúsculas que el examen imprime (KEY WORD de Part 4, palabra raíz de Part 3), en Literata 600 con tracking 0,04 em.
- **Cifras.** `font-variant-numeric: tabular-nums` en temporizadores, contadores, tablas, ejes y discos. Proporcionales en la prosa.
- **Formato español.** `Intl.NumberFormat('es-ES')`: `3120` (cuatro cifras sin separador), `12.400`, `72 %` con espacio duro, `3,1`. Fechas: «jueves, 5 de noviembre». Plurales con `plural()`.
- **Medida.** Inglés de examen: 60–66 caracteres por línea. Párrafos en español: 34–60.
- **Sin etiqueta encima del titular.** La fecha y el contexto van en la línea de metadatos debajo.
- **Sin énfasis decorativo.** Nada de texto en degradado ni de una palabra del titular en otro color.
- **Guiones.** `hyphens: manual` en textos de examen.

### 2.4 Clases tipográficas

```css
.t-mega, .t-display, .t-h1, .t-h2, .t-num-xl, .t-num, .t-disc { font-family: var(--font-ui); }
.t-mega    { font-size: 128px; line-height: 112px; font-weight: 900; font-stretch: 62%; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.t-display { font-size: 72px;  line-height: 68px;  font-weight: 900; font-stretch: 62%; letter-spacing: -0.015em; font-variant-numeric: tabular-nums; }
.t-h1      { font-size: 64px;  line-height: 60px;  font-weight: 800; font-stretch: 75%; letter-spacing: -0.025em; text-wrap: balance; }
.t-h2      { font-size: 34px;  line-height: 38px;  font-weight: 800; font-stretch: 75%; letter-spacing: -0.015em; }
.t-h3      { font: 700 21px/26px var(--font-ui); letter-spacing: -0.005em; }
.t-h4      { font: 700 17px/22px var(--font-ui); }
.t-lead    { font: 450 21px/30px var(--font-ui); color: var(--color-text-2); }
.t-body    { font: 400 15px/22px var(--font-ui); }
.t-body-strong { font: 650 15px/22px var(--font-ui); }
.t-small   { font: 500 13px/18px var(--font-ui); }
.t-caption { font: 600 12px/16px var(--font-ui); letter-spacing: 0.01em; }
.t-num-xl  { font-size: 52px; line-height: 44px; font-weight: 900; font-stretch: 62%; letter-spacing: -0.01em; font-variant-numeric: tabular-nums; }
.t-num     { font-size: 17px; line-height: 22px; font-weight: 800; font-stretch: 75%; font-variant-numeric: tabular-nums; }
.t-disc    { font-size: 11px; line-height: 12px; font-weight: 800; font-stretch: 75%; letter-spacing: 0.03em; font-variant-numeric: tabular-nums; }

/* Inglés del examen: siempre dentro de lang="en" */
.t-en-title   { font: 600 30px/36px var(--font-en); letter-spacing: -0.01em; text-wrap: balance; }
.t-en-body    { font: 400 18px/32px var(--font-en); }
.t-en-cloze   { font: 400 18px/34px var(--font-en); }
.t-en-stem    { font: 500 19px/28px var(--font-en); }
.t-en-option  { font: 400 18px/24px var(--font-en); }
.t-en-example { font: italic 400 19px/30px var(--font-en); }
.t-en-word    { font: 600 44px/48px var(--font-en); letter-spacing: -0.01em; }
.t-en-rubric  { font: italic 400 15px/22px var(--font-en); color: var(--color-text-2); }

@media (max-width: 767px) {
  .t-mega { font-size: 96px; line-height: 84px; }
  .t-h1   { font-size: 44px; line-height: 44px; }
  .t-h2   { font-size: 28px; line-height: 32px; }
  .t-lead { font-size: 18px; line-height: 26px; }
}
```

El atajo `font:` reinicia `font-stretch`; en las clases que lo usan el ancho es 100 %, que es lo que se quiere. Si un componente necesita otro ancho, `font-stretch` va después.

---

## 3. Color

### 3.1 Estrategia

**Contenida, con color ganado.** Neutros de papel y tinta; un color comprometido para el armazón (el raíl azul tinta, la tapa del álbum); color solo con trabajo que hacer: identidad de componente (cromos, anillos, gráficos, etiquetas), XP, estados y láminas. Los únicos degradados son las láminas, que son un material.

Escena física: una persona estudiando sola, sobre todo de tarde y noche con luz de lámpara, y ratos sueltos de día con el móvil. Los dos temas son de primera; por defecto sigue al sistema.

### 3.2 Tokens

```css
:root {
  color-scheme: light;
  --font-ui: "Archivo Variable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  --font-en: "Literata Variable", Georgia, "Times New Roman", serif;
  --font-code: ui-monospace, "Cascadia Code", "SF Mono", Consolas, monospace;

  /* Papel y tinta */
  --color-bg: #ffffff;
  --color-surface: #ffffff;
  --color-surface-2: #f4f5fa;
  --color-surface-3: #ebecf4;
  --color-line: #e1e3ec;
  --color-line-strong: #c5c8d6;
  --color-slot: #818599;            /* trazo de hueco vacío: 3,65:1 */
  --color-text: #15172e;
  --color-text-2: #484b63;
  --color-text-3: #676a80;
  --color-text-disabled: #9a9dae;

  /* Raíl (tapa del álbum) y acción */
  --color-shell: #07277d;
  --color-shell-hover: #0e318f;
  --color-shell-press: #051f67;
  --color-on-shell: #ffffff;
  --color-on-shell-2: #c4c8e6;
  --color-action: #07277d;
  --color-action-hover: #0e318f;
  --color-action-press: #051f67;
  --color-on-action: #ffffff;
  --color-focus: #3764f3;
  --color-focus-on-shell: #fac131;
  --color-selection: #d9e5fe;
  --color-data: #07277d;            /* serie única en gráficos */

  /* XP */
  --color-xp: #f2b100;
  --color-xp-strong: #c2840f;
  --color-xp-ink: #7e4f04;
  --color-xp-tint: #fef3d5;

  /* Estados */
  --color-success: #137738; --color-success-strong: #20a04e; --color-success-bg: #e6fae9; --color-success-line: #9fd3a9;
  --color-error: #af2b25;   --color-error-strong: #d9372b;   --color-error-bg: #feeeec;   --color-error-line: #f2a89d;
  --color-warning: #895706; --color-warning-strong: #f2a618; --color-warning-bg: #fef4e0;
  --color-success-solid: #137738; --color-on-success-solid: #ffffff;   /* fondos con texto encima */
  --color-error-solid: #d9372b;   --color-on-error-solid: #ffffff;

  /* Componentes del examen: color de datos (cambia con el tema) */
  --skill-reading: #5b3fd1;   --skill-reading-tint: #eeeffe;
  --skill-uoe: #0f9d8a;       --skill-uoe-tint: #d9f8f1;
  --skill-writing: #d96a00;   --skill-writing-tint: #ffece1;
  --skill-listening: #1e90d8; --skill-listening-tint: #e5f2fd;
  --skill-speaking: #c2255c;  --skill-speaking-tint: #fdebee;

  /* Caras de cromo: objetos impresos, iguales en los dos temas y con su tinta (todas >= 4,5:1) */
  --face-reading: #5b3fd1;   --on-face-reading: #ffffff;
  --face-uoe: #0f9d8a;       --on-face-uoe: #15172e;
  --face-writing: #d96a00;   --on-face-writing: #15172e;
  --face-listening: #1e90d8; --on-face-listening: #15172e;
  --face-speaking: #c2255c;  --on-face-speaking: #ffffff;
  --face-paper: #ffffff;     --on-face-paper: #15172e;
  --face-ink: #07277d;       --on-face-ink: #ffffff;
  --sticker-paper: #ffffff;  --sticker-ink: #15172e;

  /* Láminas */
  --foil-gold:   linear-gradient(115deg, #f8dc7f 0%, #e5ab12 24%, #fff1bd 42%, #d79a0c 60%, #f3cf5f 80%, #c4860a 100%);
  --foil-silver: linear-gradient(115deg, #eef0f6 0%, #b4b9c8 24%, #ffffff 42%, #9fa5b6 60%, #e0e3ec 80%, #9097aa 100%);
  --foil-bronze: linear-gradient(115deg, #f0bf97 0%, #c4763f 24%, #f9d8bd 42%, #ad6236 60%, #e6ab7e 80%, #98512d 100%);
  --foil-holo:   linear-gradient(115deg, #ffd0ea 0%, #bcd5ff 22%, #c6fbe6 44%, #fff1a8 64%, #e2c6ff 84%, #ffd0ea 100%);
  --foil-sheen:  linear-gradient(105deg, transparent 38%, rgb(255 255 255 / .85) 50%, transparent 62%);
}

/* Tema oscuro: mismos valores bajo los dos selectores */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { /* pega aquí el bloque de abajo */ }
}
:root[data-theme="dark"] {
  color-scheme: dark;
  --color-bg: #0e1019;
  --color-surface: #141622;
  --color-surface-2: #1c1e2d;
  --color-surface-3: #26293a;
  --color-line: #2a2c3d;
  --color-line-strong: #43465b;
  --color-slot: #6d7083;            /* 3,88:1 */
  --color-text: #eef0f7;
  --color-text-2: #c1c3d1;
  --color-text-3: #9a9daf;
  --color-text-disabled: #656878;
  --color-shell: #091a59;
  --color-shell-hover: #0f246e;
  --color-shell-press: #061348;
  --color-on-shell: #ffffff;
  --color-on-shell-2: #b9bedf;
  --color-action: #3762ea;
  --color-action-hover: #2f59df;
  --color-action-press: #2a52d8;
  --color-on-action: #ffffff;
  --color-focus: #84a8fe;
  --color-focus-on-shell: #fac131;
  --color-selection: #223566;
  --color-data: #5a87fd;
  --color-xp: #fac131; --color-xp-strong: #dfa11a; --color-xp-ink: #f4cc64; --color-xp-tint: #3c2b02;
  --color-success: #67d283; --color-success-strong: #3bb360; --color-success-bg: #122d19; --color-success-line: #2b6339;
  --color-error: #fa897b;   --color-error-strong: #ec5545;   --color-error-bg: #3f1915;   --color-error-line: #8e3f36;
  --color-warning: #f7c15f; --color-warning-strong: #efa831; --color-warning-bg: #362607;
  --color-success-solid: #17843f; --color-error-solid: #cc3529;
  --skill-reading: #8068ec;   --skill-reading-tint: #2a284f;
  --skill-uoe: #0f9d8a;       --skill-uoe-tint: #07362f;
  --skill-writing: #d96a00;   --skill-writing-tint: #482206;
  --skill-listening: #2a98de; --skill-listening-tint: #09314c;
  --skill-speaking: #e8578a;  --skill-speaking-tint: #4a1d28;
  --sticker-paper: #e9eaf2;   /* el troquel se atenúa; las caras --face-* no cambian */
}
```

Ningún componente usa colores literales: todo pasa por estos tokens (ARCHITECTURE.md §8.4). Las sombras del tema oscuro están en §4.3.

### 3.3 Los cinco componentes

| Componente | Partes que puntúan | Color claro / oscuro | Tinte claro / oscuro | Cara de cromo y tinta | Forma |
|---|---|---|---|---|---|
| Reading | R&UoE Part 1, 5, 6, 7 | `#5B3FD1` / `#8068EC` | `#EEEFFE` / `#2A284F` | `#5B3FD1`, blanco | cuadrado |
| Use of English | R&UoE Part 2, 3, 4 | `#0F9D8A` / `#0F9D8A` | `#D9F8F1` / `#07362F` | `#0F9D8A`, tinta | rombo |
| Writing | Part 1, 2 | `#D96A00` / `#D96A00` | `#FFECE1` / `#482206` | `#D96A00`, tinta | triángulo |
| Listening | Part 1–4 | `#1E90D8` / `#2A98DE` | `#E5F2FD` / `#09314C` | `#1E90D8`, tinta | círculo |
| Speaking | Part 1–4 | `#C2255C` / `#E8578A` | `#FDEBEE` / `#4A1D28` | `#C2255C`, blanco | cápsula |

La Part 1 (multiple-choice cloze) puntúa en **Reading** según la auditoría §6.1, aunque parezca de Use of English: su color y su forma siguen al componente, no al formato. El componente de cada parte llega en los datos; la UI nunca lo deduce.

**Validación** (método y script de la skill `dataviz`, simulación Machado 2009):

| Prueba | Claro (sobre `#FFFFFF`) | Oscuro (sobre `#171927`) |
|---|---|---|
| Daltonismo, pares adyacentes en orden oficial | ΔE 13,6 (objetivo ≥ 8) | ΔE 13,6 |
| Visión normal, pares adyacentes | ΔE 25,1 (mínimo 15) | ΔE 24,9 |
| Contraste de marca frente a la superficie | ≥ 3,38:1 | ≥ 4,24:1 |
| Todos los pares (dispersión, pequeños múltiplos) | ΔE 8,5 | ΔE 5,7 (raspberry frente a teal) |

Reglas que salen de la validación:

1. El orden es fijo y oficial: Reading, Use of English, Writing, Listening, Speaking. Nunca se reordena ni se recicla un color.
2. El color sigue a la entidad, nunca a la posición: filtrar no repinta.
3. **Codificación secundaria obligatoria**: forma más nombre en todo gráfico con dos o más componentes (los pares no adyacentes en oscuro no bastan solo con color).
4. El texto nunca viste el color del componente: nombres y valores en tinta, con la forma de color al lado.
5. Un gráfico de una sola serie usa `--color-data`, no un color de componente.

### 3.4 XP y láminas

- **XP** es oro: `--color-xp` para rellenos (barra, ficha volante, etiqueta «Nuevo»), `--color-xp-ink` para texto sobre papel, `--color-xp-tint` de fondo en las etiquetas `+40 XP`, `--color-xp-strong` para el contorno de la moneda.
- **Moneda de XP**: círculo de 22 px con `--foil-gold`, contorno interior de 1,5 px `--color-xp-strong` y una estrella `#7E4F04` de 12 px.
- **Láminas**: el nivel (`tier` en datos) elige la lámina: `bronze`, `silver`, `gold`, `holo`. Encima, al pasar el ratón o al desbloquear, una pasada de `--foil-sheen` (§6.3). Los cromos de nivel son siempre de oro.
- Texto sobre lámina: siempre `#15172E` (contraste ≥ 6:1 en las cuatro).

### 3.5 Estados

| Estado | Texto | Fondo | Borde o línea | Relleno con texto blanco | Icono |
|---|---|---|---|---|---|
| Correcto | `--color-success` | `--color-success-bg` | `--color-success-line` | `--color-success-solid` | check |
| Incorrecto | `--color-error` | `--color-error-bg` | `--color-error-line` | `--color-error-solid` | x |
| Aviso | `--color-warning` | `--color-warning-bg` | `--color-warning-strong` | (texto tinta sobre `--color-warning-strong`) | alert |
| Información | `--color-text` | `--color-surface-2` | `--color-line` | `--color-action` | info |

Ningún estado se comunica solo con color: siempre icono y texto.

### 3.6 Contraste verificado (WCAG 2.1 AA)

| Par | Claro | Oscuro |
|---|---|---|
| Texto / fondo | 17,59 | 16,66 |
| Texto 2 / fondo (o superficie) | 8,53 | 10,27 |
| Texto 3 / fondo | 5,32 | 7,06 |
| Texto 3 / superficie 2 | 4,88 | 6,14 |
| Texto 3 / superficie 3 | 4,52 | 5,35 |
| Blanco / raíl | 13,16 | 16,11 |
| Texto secundario del raíl / raíl | 7,99 | 8,82 |
| Blanco / acción | 13,16 | 5,12 |
| Blanco / acción en hover | 11,32 | 5,81 |
| Acción / fondo (límite de botón) | 13,16 | 3,70 |
| Foco / fondo (componente de UI, mínimo 3) | 4,91 | 8,14 |
| Foco del raíl / raíl | 7,98 | 6,91 |
| Texto XP / fondo | 6,98 | 12,35 |
| Texto XP / tinte XP | 6,32 | 8,88 |
| Oro / cara de tinta (nota del cromo de simulacro) | 6,94 | 6,94 |
| Tinta / oro | 9,27 | 11,51 |
| Éxito / fondo | 5,64 | 10,05 |
| Éxito / fondo de éxito | 5,16 | 7,86 |
| Blanco / relleno de éxito | 5,64 | 4,76 |
| Error / fondo | 6,57 | 8,07 |
| Error / fondo de error | 5,84 | 6,56 |
| Blanco / relleno de error | 4,63 | 5,11 |
| Aviso / fondo | 6,12 | 11,52 |
| Trazo de hueco / fondo (mínimo 3) | 3,65 | 3,88 |
| Tinta de cara: Reading, UoE, Writing, Listening, Speaking | 6,83 · 5,20 · 5,04 · 5,06 · 5,66 | iguales (las caras no cambian) |

Todos los valores salen del script de contraste de la skill `dataviz` (WCAG 2). El detector de Impeccable pasó sobre la vista previa sin fallos de contraste.

---

## 4. Layout

### 4.1 Espaciado (base 4 px)

```css
:root {
  --space-1: 4px;  --space-2: 8px;  --space-3: 12px; --space-4: 16px;
  --space-5: 20px; --space-6: 24px; --space-7: 32px; --space-8: 40px;
  --space-9: 48px; --space-10: 64px; --space-11: 80px; --space-12: 96px;
}
```

Grupos apretados y separación generosa: dentro de un componente, 4–12 px; entre componentes de una sección, 16–24 px; entre secciones, 40–48 px; siempre más espacio encima de un título que debajo.

### 4.2 Radios (por jerarquía)

```css
:root {
  --radius-xs: 4px;   /* esquinas mínimas */
  --radius-sm: 8px;   /* huecos de texto, teclas de opción, kbd */
  --radius-md: 12px;  /* botones, campos, opciones, paneles pequeños */
  --radius-sticker: 14px;  /* cromos y huecos de cromo */
  --radius-lg: 16px;  /* paneles y pozos */
  --radius-xl: 24px;  /* diálogos, zonas de especificación */
  --radius-full: 999px;    /* chips, píldoras, discos */
}
```

Cuanto más pequeño el objeto, más pequeño el radio. Nunca el mismo radio para todo.

### 4.3 Elevación

El papel es plano: las secciones se separan con espacio o con un filete. Solo los objetos que se despegan llevan sombra, y todas tienen desplazamiento y desenfoque.

```css
:root {
  --shadow-sticker: 0 1px 1px rgb(21 23 46 / .06), 0 6px 14px -8px rgb(21 23 46 / .30);
  --shadow-raise:   0 2px 4px rgb(21 23 46 / .06), 0 18px 32px -16px rgb(21 23 46 / .34);
  --shadow-pop:     0 4px 12px -4px rgb(21 23 46 / .12), 0 24px 48px -20px rgb(21 23 46 / .32);
  --shadow-modal:   0 40px 100px -32px rgb(8 12 40 / .55), 0 2px 8px rgb(8 12 40 / .10);
}
:root[data-theme="dark"] {  /* y en el bloque prefers-color-scheme */
  --shadow-sticker: 0 1px 1px rgb(0 0 0 / .45), 0 8px 18px -8px rgb(0 0 0 / .75);
  --shadow-raise:   0 2px 4px rgb(0 0 0 / .4), 0 20px 36px -16px rgb(0 0 0 / .8);
  --shadow-pop:     0 0 0 1px rgb(255 255 255 / .06), 0 24px 48px -16px rgb(0 0 0 / .8);
  --shadow-modal:   0 0 0 1px rgb(255 255 255 / .07), 0 40px 100px -24px rgb(0 0 0 / .9);
}
```

| Nivel | Token | Para |
|---|---|---|
| 0 | ninguno | páginas, secciones, filas, pozos |
| 1 | `--shadow-sticker` | cromos pegados |
| 2 | `--shadow-raise` | cromo en hover o arrastre, tarjeta de vocabulario |
| 3 | `--shadow-pop` | menús, paleta, toasts, tooltips |
| 4 | `--shadow-modal` | diálogos |

### 4.4 Bordes y filetes

| Uso | Valor |
|---|---|
| Filete de sección (bajo el título) | `1px solid var(--color-line)` |
| Borde de campo, botón secundario, opción | `1px` o `1.5px solid var(--color-line-strong)` |
| Hueco de cromo y de día de racha | `1.5px dashed var(--color-slot)` |
| Anillo de foco | `outline: 2px solid var(--color-focus); outline-offset: 2px` |
| Prohibido | borde lateral de color de más de 1 px en tarjetas, avisos o filas |

### 4.5 Rejilla

- 12 columnas. Margen de página 32 px (escritorio), 16 px (móvil). Separación entre columnas 32 px, 24 px por debajo de 1280 px.
- Ancho máximo de contenido: 1120 px. Texto de examen: 64 caracteres (≈ 640 px a 18 px).
- Repartos habituales: 8 + 4 (Inicio, Teoría), 7 + 5 (reproductores: texto y panel), 12 (catálogos, Progreso).

### 4.6 Armazón de la app

```text
Escritorio (≥ 1280 px)
┌──────────────┬──────────────────────────────────────────────────────────────┐
│ [B2] learnish│ [ Buscar en Learnish        Ctrl K ]   (llama 13) (● 3120 XP ▬ 7) (C) │
│              ├──────────────────────────────────────────────────────────────┤
│ ▣ Inicio     │                                                              │
│   Teoría     │                       <main id="main">                       │
│   Práctica   │                                                              │
│   Simulacros │                                                              │
│              │                                                              │
│   Repaso     │                                                              │
│   Vocabulario│                                                              │
│              │                                                              │
│   Progreso   │                                                              │
│   Logros     │                                                              │
│ ──────────── │                                                              │
│   Pruebas    │                                                              │
│   Ajustes    │                                                              │
└──────────────┴──────────────────────────────────────────────────────────────┘
```

| Zona | Especificación |
|---|---|
| Raíl | Fondo `--color-shell`. Ancho 232 px (≥ 1280 px), 76 px solo iconos (768–1279 px), oculto en móvil. Padding 18 px 12 px. Grupos separados por 14 px, sin etiquetas: Inicio · Teoría, Práctica, Simulacros · Repaso, Vocabulario · Progreso, Logros. Abajo, tras un filete `rgb(255 255 255 / .12)`: Pruebas y Ajustes. **Pruebas siempre visible.** |
| Elemento del raíl | 40 px de alto, radio 10, icono 24 px + texto 15/650. Reposo `--color-on-shell-2`; hover fondo `rgb(255 255 255 / .08)` y texto blanco; activo: cromo blanco (fondo `#FFFFFF`, sombra `0 1px 0 rgb(0 0 0/.1), 0 8px 16px -10px rgb(0 0 0/.6)`) con texto e icono `--color-shell`; foco: anillo `--color-focus-on-shell`. En el raíl compacto, tooltip con el nombre. |
| Barra superior | 64 px, dentro de la columna de contenido, pegajosa. Izquierda: botón de búsqueda (340 px, `--color-surface-2`, «Buscar en Learnish» y `Ctrl K`). Derecha: ficha de racha, ficha de XP (moneda, total, minibarra 56 px, disco de nivel) y avatar (menú: Perfil y ajustes, Tema, Atajos de teclado). |
| Modo foco | Rutas `layout: 'focus'` (reproductores y simulacro): raíl compacto, sin barra superior; la cabecera del reproductor (§7) la sustituye. En móvil, sin barra inferior. |
| Móvil (< 768 px) | Barra superior de 56 px: marca, título de la página, búsqueda (icono), racha y XP (sin minibarra). Barra inferior fija de 64 px + `env(safe-area-inset-bottom)`: Inicio, Estudiar, Repasar, Progreso, Más. |
| Destinos de móvil | Estudiar: centro con Teoría, Práctica y Simulacros. Repasar: Repaso y Vocabulario. Progreso: pestañas Progreso y Logros. Más: Ajustes, Pruebas, Buscar, Tema. |
| Landmarks | `<nav aria-label="Principal">`, `<header>`, `<main id="main">`, enlace «Saltar al contenido» como primer foco. |

### 4.7 Puntos de corte

| Token | Desde | Cambios |
|---|---|---|
| `xs` | 360 px | mínimo soportado; una columna |
| `sm` | 480 px | confeti a escala completa; anillos en 2 columnas |
| `md` | 768 px | raíl compacto de 76 px; desaparece la barra inferior |
| `lg` | 1024 px | reproductores en dos columnas (7 + 5); Inicio con la cabecera 8 + 4 |
| `xl` | 1280 px | raíl de 232 px con texto; anillos en 5 columnas |
| `2xl` | 1536 px | solo crece el margen; el contenido no pasa de 1120 px |

El diseño responde con estructura (raíl, columnas, barra inferior), no con tipografía fluida. Los gráficos se dibujan al ancho real del contenedor para que el texto de ejes siga a 12 px.

### 4.8 Capas

```css
:root {
  --z-sticky: 10;  --z-rail: 20;  --z-topbar: 30;  --z-dropdown: 40;
  --z-toast: 60;   --z-modal: 70; --z-confetti: 80; --z-palette: 90; --z-skip: 100;
}
```

Los `<dialog>` modales viven en la capa superior del navegador, por encima de cualquier `z-index`: el confeti sobre un diálogo se dibuja en un lienzo dentro del propio diálogo (§6.5).

---

## 5. Iconografía e ilustración

### 5.1 Iconos

Sprite SVG propio en `design/icons/` (ARCHITECTURE.md §8.4), sin librería de iconos ni emojis.

- Rejilla 24 × 24, trazo 1,75 px, extremos y uniones redondeados, `stroke="currentColor"`, sin relleno salvo las formas de componente y la llama.
- Tamaños: 16 (en línea con texto pequeño), 20 (por defecto), 24 (navegación), 32 (estados vacíos dentro de huecos).
- Siempre `aria-hidden="true"` si acompañan a texto; si van solos, el botón lleva `aria-label`.

| Grupo | Iconos |
|---|---|
| Navegación | `home`, `book` (Teoría), `pencil` (Práctica), `stopwatch` (Simulacros), `repeat-clock` (Repaso), `cards` (Vocabulario), `chart` (Progreso), `album` (Logros: cromo con retrato y banda), `flask` (Pruebas), `sliders` (Ajustes) |
| Barra superior | `search`, `flame` (relleno, `#F08A12`), `coin` (dentro de la moneda: `star`), `user`, `sun`, `moon`, `monitor`, `chevron-down`, `keyboard` |
| Reproductores | `play`, `pause`, `replay`, `speed`, `volume`, `headphones`, `mic`, `stop`, `record` (punto relleno), `text` (transcripción), `flag`, `grid` (navegador), `clock`, `timer`, `eye`, `eye-off`, `image-scene`, `chevron-left`, `chevron-right`, `arrow-left`, `arrow-right` |
| Estados | `check`, `x`, `check-circle`, `x-circle`, `info`, `alert`, `bulb` (explicación), `plug` (servidor), `refresh`, `loader` |
| Datos y acciones | `calendar`, `target`, `trend-up`, `trend-down`, `filter`, `layers`, `plus`, `minus`, `more`, `external`, `copy`, `trash`, `lock`, `unlock`, `key`, `message-check` (feedback con IA), `upload`, `download` |
| Emblemas de insignia (claves de ARCHITECTURE.md §6.6) | `footprints`, `flame`, `target`, `list-checks`, `medal`, `crosshair`, `sparkles`, `repeat`, `hammer`, `pen-line`, `feather`, `layers`, `ear`, `mic`, `message-circle`, `brain`, `shield-check`, `book-open`, `trophy`, `graduation-cap`, `star`, `mountain`, `crown` |

Los emblemas usan las mismas reglas de trazo; dentro de la medalla del cromo se dibujan a 52 % del diámetro. La clave `repeat` (insignia Transformista) es el par de flechas en bucle, distinto de `repeat-clock` (Repaso).

### 5.2 Formas de componente

Rellenas, `fill="currentColor"`, en caja de 24. Se usan a 10–18 px en etiquetas, leyendas, marcadores de gráfico y cromos.

| Componente | Forma | Trazado |
|---|---|---|
| Reading | cuadrado (la página) | `<rect x="4.5" y="4.5" width="15" height="15" rx="2.5"/>` |
| Use of English | rombo (la pieza que encaja) | `<path d="M12 2.8a1.6 1.6 0 0 1 1.1.5l7.6 7.6a1.6 1.6 0 0 1 0 2.2l-7.6 7.6a1.6 1.6 0 0 1-2.2 0l-7.6-7.6a1.6 1.6 0 0 1 0-2.2l7.6-7.6a1.6 1.6 0 0 1 1.1-.5z"/>` |
| Writing | triángulo (la plumilla) | `<path d="M10.6 4.3a1.6 1.6 0 0 1 2.8 0l8 14.1a1.6 1.6 0 0 1-1.4 2.4H4a1.6 1.6 0 0 1-1.4-2.4z"/>` |
| Listening | círculo (la onda) | `<circle cx="12" cy="12" r="8.5"/>` |
| Speaking | cápsula (la boca) | `<rect x="2" y="7.2" width="20" height="9.6" rx="4.8"/>` |

Las formas se distinguen por silueta y proporción incluso en gris (cuadrado frente a cápsula: 1:1 frente a 2:1).

### 5.3 Cromos

```text
         ┌───────────────────────────┐  ← troquel: 4 px de --sticker-paper, radio 14, --shadow-sticker
         │ (002)                     │  ← disco de número: 26 × 20, t-disc, fondo papel, tinta
         │                           │
         │          7/8              │  ← cifra grande: Archivo 62 %, 900, 30 % del ancho; sufijo a .62 em
         │                    ▓▓▓    │  ← emblema de forma, 78 % del ancho, opacidad .14, sangrado abajo a la derecha
         ├───────────────────────────┤  ← la cara ocupa el 72 % del alto
         │ The return of the hand…   │  ← banda blanca 28 %: título 12/14 700 (Literata 600 si es inglés), 2 líneas
         │ Part 1, 88 %              │  ← metadatos 11/13 600 #555870
         └───────────────────────────┘
```

| Variante | Cara | Tinta de cara | Contenido de la cara | Para |
|---|---|---|---|---|
| `component` | `--face-<componente>` | `--on-face-<componente>` | mejor nota (`7/8`) + emblema de forma | tareas de práctica (las 77 de R&UoE, Listening, Writing y Speaking) |
| `paper` | `--face-paper` con filete interior `#E1E3EC` | `--on-face-paper` | título del tema en Literata (`Conditionals`) | mini-tests de teoría |
| `ink` | `--face-ink` | blanco; la nota en `--color-xp` | nota estimada (`168`) | simulacros |
| `bronze`, `silver`, `gold`, `holo` | lámina | `#15172E` | medalla (círculo blanco al 55 %, contorno 2 px) con el emblema | insignias |
| `gold-level` | `--foil-gold` | `#15172E` | «Nivel» + número (`t-mega` reducido) | subida de nivel |

Esto corrige la tabla de ARCHITECTURE.md §8.4, que asignaba `paper` a las tareas: las tareas llevan la cara de su componente.

**Tamaños**: S 64 × 85 (tira del álbum en Inicio, sin banda; solo disco y forma centrada), M 132 × 176 (álbum y logros), L 176 × 235 (resultados y diálogos). En la vista de resultados, el cromo M se presenta a 1,9× antes de pegarse.

**Giro**: los cromos pegados en un álbum o en logros llevan un giro entre −2° y 2° derivado del número (`((n * 37) % 5 - 2) * 1deg`), para que la página parezca pegada a mano pero sea estable. En listas y tablas, sin giro.

**Estados**

| Estado | Aspecto |
|---|---|
| Conseguido | cromo completo |
| Nuevo (no visto) | píldora «Nuevo» (oro) sobre la esquina superior derecha y una pasada de brillo la primera vez que entra en pantalla |
| Hover (puntero fino) | sube 3 px, `--shadow-raise`; en láminas, pasada de brillo |
| Foco | anillo de foco a 3 px y se revela la línea de datos sin mover nada (fecha, intentos, mejor nota) |
| Hueco | mismo tamaño, `1.5px dashed --color-slot`, disco con contorno, sin cara; en insignias, emblema fantasma (opacidad .35), nombre visible y criterio en el foco |
| Hueco con progreso | como hueco, más barra de 4 px y «13 de 30 días» (insignias con `x/n`) |
| Bloqueado | no existe: todo hueco es alcanzable y dice cómo |

**Insignias**: la lámina codifica el nivel y la banda lo repite con puntos (1 bronce, 2 plata, 3 oro; holo dice «Holo»), así que no depende del color. Las 25 insignias, su criterio, emblema y nivel vienen de ARCHITECTURE.md §6.6; la página de Logros las muestra en ese orden con los números 01–25.

### 5.4 Ilustración

- Estilo «cromo ilustrado»: vectores planos, como mucho 4 colores por pieza (un color de componente, tinta, papel y un neutro), sin degradados (salvo lámina), contorno blanco troquelado de 3 px alrededor de la pieza entera, nunca dentro.
- Personas geométricas: cabeza circular y cuerpo de rectángulo redondeado, sin rasgos salvo ojos opcionales. Sin texto dentro de la ilustración.
- **Sin mascota.** Los estados vacíos usan el propio hueco numerado con un icono de 32 px dentro (opacidad .35).
- Servidor caído: hueco con el icono `plug`.

### 5.5 Escenas de Speaking Part 2

No hay fotos (ARCHITECTURE.md §5.12): cada escena llega con `caption`, `description` (30–70 palabras) y 2–5 `keywords` de una lista cerrada. La UI compone una **lámina de pictogramas** de 4:3:

```text
┌ Escena A ─────────────────────────────┐
│ [lugar 48]                [clima 40]  │   fondo: --skill-speaking-tint
│                                       │
│             [actividad 96]            │   pictogramas: trazo 2 px a escala 48, tinta;
│   [personas 64]          [extra 40]   │   1–2 formas con relleno --face-speaking a .25
└───────────────────────────────────────┘
People studying in a library            ← caption, t-h4 en Literata 600
Two teenagers share a table covered…    ← description, t-en-body a 15/22 (visible y como texto alternativo)
```

| Categoría | Claves | Posición (máximo) |
|---|---|---|
| Lugar | city, village, countryside, beach, mountain, forest, park, garden, home, kitchen, classroom, office, library, museum, hospital, shop, market, restaurant, cafe, stadium, gym, concert, festival, theatre, cinema, airport | arriba a la izquierda (1) |
| Personas | people, family, friends, children, teenagers, elderly, crowd, alone | abajo a la izquierda (1) |
| Actividad | camping, hiking, swimming, running, football, cycling, cooking, reading, painting, music, dancing, volunteering, studying, working, shopping, celebration, computer, phone | centro (1; la segunda va a «extra») |
| Transporte | train, bus, car, bicycle, boat, plane | centro si no hay actividad; si no, «extra» |
| Clima y hora | rain, snow, sun, night | arriba a la derecha (1); `night` oscurece el fondo a `--color-shell` con pictogramas blancos |
| Compañía | animals, dog | abajo a la derecha (1) |

Si no hay actividad ni transporte, el lugar pasa al centro a 96 px. Las dos escenas se muestran lado a lado (apiladas en móvil) con un disco «A» y «B». Los 65 pictogramas siguen las reglas de §5.1 y se dibujan una vez para el sprite.

---

## 6. Movimiento

### 6.1 Principios

1. **El movimiento confirma, no decora.** Cada animación responde a una acción o a un cambio de estado.
2. **Celebrar en proporción.** Lo frecuente es rápido y discreto; lo raro puede tener coreografía.
3. **Rápido al entrar, más rápido al salir.** Las salidas duran un 60–70 % de la entrada.
4. **Nunca bloquear.** Todo se puede saltar y la interfaz responde durante cualquier celebración.
5. **El teclado es instantáneo.** La paleta y los atajos no animan; navegar con flechas por el raíl tampoco.
6. **Movimiento reducido = la misma información, sin desplazamientos.** Se quitan caídas, vuelos, sacudidas y confeti; se conservan opacidad, color y texto.

### 6.2 Tokens

```css
:root {
  --dur-press: 120ms;  --dur-fast: 160ms;  --dur-base: 220ms;  --dur-slow: 320ms;
  --dur-flip: 400ms;   --dur-snap: 550ms;  --dur-fill: 700ms;
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);        /* entradas y respuestas */
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);    /* movimiento en pantalla, giro de tarjeta */
  --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);     /* hojas inferiores */
  --ease-snap: cubic-bezier(0.34, 1.32, 0.64, 1);    /* cromo que se pega (rebote leve) */
}
```

```js
// lib/motion.js (motion/react)
export const ease = { out: [0.23, 1, 0.32, 1], inOut: [0.77, 0, 0.175, 1], drawer: [0.32, 0.72, 0, 1], snap: [0.34, 1.32, 0.64, 1], fly: [0.45, 0, 0.2, 1] };
export const dur = { press: 0.12, fast: 0.16, base: 0.22, slow: 0.32, flip: 0.4, snap: 0.55, fill: 0.7 };
export const spring = {
  snappy:  { type: 'spring', duration: 0.3,  bounce: 0 },    // indicador del raíl, layout
  sticker: { type: 'spring', duration: 0.55, bounce: 0.28 }, // cromo al hueco
  pop:     { type: 'spring', duration: 0.45, bounce: 0.35 }, // llama, número de nivel
  gentle:  { type: 'spring', duration: 0.5,  bounce: 0.1 },  // diálogos
};
export const stagger = { step: 0.04, max: 8 };               // 40 ms por elemento, tope de 8 (320 ms)
```

Solo se animan `transform`, `opacity`, `clip-path`, `filter` acotado y `stroke-dashoffset`. Nunca `width`, `height`, `top` ni márgenes (la barra usa `scaleX`; el panel de feedback, `grid-template-rows`).

### 6.3 Especificación por patrón

| Patrón | Disparador | Qué cambia | Tiempo y curva | Movimiento reducido |
|---|---|---|---|---|
| Pulsar | `:active` en botones, opciones, chips | `scale(.97)` (opción .985, chip de navegador .95) | 120 ms `--ease-out` | sin escala |
| Hover | puntero fino (`@media (hover: hover) and (pointer: fine)`) | fondo y borde | 160 ms `ease` | igual |
| Cambio de página | ruta nueva | solo `<main>`: opacidad 0 → 1 y `translateY(8px → 0)`; salida a opacidad 0 | entrada 220 ms `--ease-out`; salida 120 ms | opacidad, 120 ms |
| Indicador del raíl | cambia `aria-current` | el cromo blanco se desplaza con `transform` | 300 ms `--ease-out` | instantáneo; con teclado, siempre instantáneo |
| Lista escalonada | primera aparición de una lista provocada por el usuario (resultados, página del álbum, rejilla de insignias) | por elemento: opacidad y `translateY(6px → 0)` | 260 ms `--ease-out`, 40 ms entre elementos, máximo 8 | sin escalonado |
| Barra de progreso | valor nuevo | `scaleX` desde el valor anterior | 700 ms `--ease-out`; desde 0 solo la primera vez por sesión | salto directo |
| Anillo | primera vez visible / valor nuevo | `stroke-dashoffset` | 800 ms `--ease-out` | valor final |
| Contador | XP, notas, porcentajes | interpolación con cifras tabulares | 400 ms + 8 ms por unidad, máximo 900 ms, `1 − (1 − t)^4` | valor final |
| Acierto | respuesta correcta | fondo y borde a éxito (160 ms); el check se dibuja (`stroke-dashoffset` 240 ms, retardo 60 ms); halo `box-shadow` de 0 a 10 px que se apaga, una vez | 560 ms | color, icono y texto, sin halo |
| Fallo | respuesta incorrecta | sacudida X 0, −7, 6, −4, 3, −1, 0 px; fondo a error; 180 ms después la correcta pasa a éxito | 360 ms `--ease-in-out` | sin sacudida; la correcta se marca a la vez |
| Panel de feedback | tras responder | `grid-template-rows: 0fr → 1fr` | 220 ms `--ease-out` | aparece sin animar la altura |
| XP volando | evento `xp` | ficha «+N XP» sale del origen (la etiqueta del feedback o el botón), sube 14 px, describe un arco y entra en la ficha de XP con `scale(.55)`; la ficha late `scale(1.08)` y el total cuenta | vuelo 760 ms `cubic-bezier(.45,0,.2,1)`; latido 260 ms | la ficha aparece y se funde en su sitio (900 ms); el total cambia sin contar |
| Pegar el cromo | evento `sticker` | aparece a 1,9× en el centro del escenario de resultados (0–22 %), se sostiene (22–50 %), vuela a su hueco con rebote y se asienta en su giro (50–100 %); el trazo del hueco se funde en 160 ms al llegar; aplastamiento `scale(1.02, .97)` de 160 ms | 1300 ms, curva por tramos (§6.7) | el hueco se sustituye por el cromo con fundido de 200 ms |
| Insignia | evento `badge` | si su hueco está en pantalla, cae 36 px girando −10° → 1° con aplastamiento al 82 %; pasada de lámina; confeti M; toast | 560 ms `--ease-snap` | toast con fundido y cromo final |
| Racha | evento `streak` (primer XP del día) | llama `scale(.85 → 1.18 → 1)` con dos parpadeos (rotación ±4°, `scaleY` 1,06); el número rueda (el viejo sale hacia arriba, el nuevo entra desde abajo) | 600 ms `spring.pop`; número 320 ms | el número cambia sin rodar |
| Riesgo de racha | sin XP hoy a partir de las 20:00 | la llama pasa a contorno y aparece un tooltip | sin animación | igual |
| Tarjeta de vocabulario | clic, Espacio o Intro | `rotateY(180deg)` con `perspective: 1200px` y `backface-visibility: hidden` | 400 ms `--ease-in-out` | fundido cruzado de 150 ms |
| Esqueleto | carga de más de 300 ms | barrido `translateX(-100% → 100%)` | 1,4 s lineal mientras carga; visible al menos 400 ms | estático |
| Toast | entra / sale | entra `translateY(12px) scale(.98)` → reposo; sale 6 px con opacidad | 220 ms / 160 ms; 4,2 s visible; pausa al pasar el ratón | opacidad |
| Diálogo | abre / cierra | tarjeta `scale(.96 → 1)` con opacidad; fondo con opacidad y `blur(3px)` | 220 ms / 150 ms | opacidad |
| Hoja inferior (móvil) | abre / cierra | `translateY(100% → 0)` | 320 ms `--ease-drawer` / 200 ms | opacidad |
| Tooltip | 500 ms de hover o foco | opacidad y `scale(.97 → 1)` desde el disparador | 125 ms; los siguientes, sin retardo ni animación | opacidad |
| Paleta (Ctrl K) | atajo, `/` o botón | nada: aparece y desaparece al instante | 0 ms | igual |
| Avisos de tiempo | quedan 10, 5 y 1 min | 10: anuncio; ≤ 5: estilo aviso y doble latido `scale(1.05)`; ≤ 1: estilo crítico | latido 2 × 300 ms | solo color y anuncio |
| Brillo de lámina | hover en insignia, desbloqueo, subida de nivel | banda `--foil-sheen` con `translateX(-110% → 110%)` | 900 ms lineal, una pasada | sin brillo |

### 6.4 Subida de nivel

Evento `level-up` (`level.leveledUp`). Diálogo nativo con la tarjeta de 440 px; el cromo `gold-level` L (176 px) cae en un hueco con el número del nivel.

| t (ms) | Elemento | Acción |
|---|---|---|
| 0–200 | fondo | opacidad 0 → .62 y `blur(0 → 3px)` |
| 0–420 | tarjeta | `scale(.96 → 1)` y opacidad, `--ease-out` |
| 0–900 | hueco discontinuo con disco «08» | visible desde el principio; se funde entre 500 y 900 |
| 260–880 | cromo dorado | cae 64 px, giro −12° → −3°, escala 1,16 → 1, aplastamiento `scale(.98, 1.02)` al 82 %, `--ease-snap` |
| 740 | confeti | ráfaga L desde el centro del cromo (64 piezas, `spread` 80) |
| 820–1580 | lámina | pasada de brillo de 760 ms |
| 920 | confeti | dos ráfagas desde los bordes de la tarjeta (30 + 30, ángulos −60° y −120°) |
| 640–1180 | titular, texto, botones | suben 8 px con opacidad, escalonados 80 ms |
| siempre | foco | en «Seguir» desde la apertura |
| cualquier momento | Esc, Intro, clic o cualquier tecla | salta al estado final; las piezas ya lanzadas terminan de caer |

Contenido: «¡Nivel 8!» (`t-h2` a 38/40), el título del nivel en la banda del cromo («Voz segura», ARCHITECTURE.md §6.5) y una frase con la XP total, lo que falta para el siguiente y el resumen de la semana. Botones: «Seguir» (primario) y «Ver mis logros» (fantasma). Si el nivel es 20, no se habla del siguiente.

### 6.5 Confeti: recortes del sobre

**Piezas**: tiras de lámina de 5 × 14 px (oro `#E5AB12`, plata `#B4B9C8`, bronce `#C4763F`), minicromos de 10 × 10 con radio 2,5 en las cinco caras de componente y puntos de 2,6 px de radio. Con `canvas-confetti`, tiras y minicromos son `confetti.shapeFromPath`; los puntos, `'circle'`.

| Tamaño | Cuándo | Piezas |
|---|---|---|
| L | subida de nivel (§6.4); simulacro completado, una vez por simulacro, al abrir el informe | 64 + 30 + 30 |
| M | insignia desbloqueada | 44 |
| S | objetivo diario cumplido (una vez al día); tarea perfecta (≥ 6 preguntas, todas con nota completa en el primer intento) | 30 / 40 |

**Nunca**: por respuesta correcta; al navegar; durante un simulacro o una parte cronometrada (se encola hasta el informe); más de una ráfaga cada 10 s (la cola las fusiona en la mayor); más de 3 ráfagas L por sesión (las siguientes bajan a M); con movimiento reducido o con el interruptor «Confeti» apagado; con la pestaña oculta.

**Física** (`canvas-confetti`): `gravity: 0.9`, `decay: 0.92`, `ticks: 220`, `startVelocity: 28–42`, `spread: 70–100`, `scalar: 1`, `disableForReducedMotion: true`. Piezas × 0,6 por debajo de 480 px y × 0,7 si `navigator.hardwareConcurrency <= 4`. Origen: el centro del elemento que celebra.

**Capa superior**: con un `<dialog>` abierto, el confeti se dibuja en un `<canvas>` hijo del diálogo creado con `confetti.create(canvas, { resize: true, useWorker: true })`; al cerrar, se limpia. Sin esto, el confeti queda detrás del fondo del diálogo.

### 6.6 Movimiento reducido

Se activa con `prefers-reduced-motion: reduce` (preferencia `system`) o con la preferencia `reduce` del perfil, que pone `html.rm` (ARCHITECTURE.md §8.4). La preferencia `full` ignora la del sistema. En Ajustes: «Animaciones: según el sistema, completas o reducidas» e interruptor «Confeti».

| Se quita | Se conserva |
|---|---|
| Caídas, vuelos, sacudidas, rebotes, giros 3D | cambios de color, iconos y texto |
| Confeti y brillo de lámina | toasts con fundido |
| Escalonado de listas, interpolación de contadores, rellenos animados | el valor final inmediato |
| Desplazamiento en cambios de página y diálogos | fundidos de 120–200 ms |
| Barrido de esqueletos | el esqueleto estático |
| `scroll-behavior: smooth` | navegación instantánea |

### 6.7 Notas de implementación

- **Curvas por tramos en WAAPI.** Una curva con rebote aplicada a toda la animación comprime los tramos de espera. Pon la curva en cada keyframe (`{ ..., easing: '...' }`) y deja la animación en lineal. El pegado de cromo usa: entrada `--ease-out`, espera lineal, vuelo `--ease-snap`.
- **Origen de transformación.** Popovers y tooltips escalan desde su disparador (`--transform-origin`); los diálogos, desde el centro.
- **`motion/react`.** `AnimatePresence` para entradas y salidas; `layoutId` para el indicador del raíl; `animate()` para contadores y vuelos (portal en `document.body`). Las animaciones de `layout` corren en el hilo principal: úsalas solo en momentos raros.
- **`will-change`** solo durante la animación. Los bucles no esenciales se paran con la pestaña oculta.
- **Cola de celebraciones** (`CelebrationProvider`, ARCHITECTURE.md §8.7): `xp` → `sticker` → `badge` → `goal` → `streak` → `level-up`, una detrás de otra; el diálogo de nivel espera a que acabe el pegado del cromo.

---

## 7. Inventario de componentes

Todos los interactivos tienen reposo, hover, foco visible, activo, desactivado y, si aplica, carga y error. Medidas mínimas de toque: 40 px en escritorio, 44 px con puntero grueso.

### 7.1 Primitivas

| Componente | Anatomía | Variantes | Estados |
|---|---|---|---|
| Button | contenedor + icono opcional (16–20) + etiqueta 15/650 | primario (`--color-action`, texto `--color-on-action`), secundario (papel, borde `--color-line-strong`), fantasma (transparente), peligro (`--color-error-solid`, solo en confirmaciones), icono (cuadrado). Tamaños sm 32 (radio 10), md 40, lg 48 (radio 12). | hover: fondo `-hover` o `--color-surface-2`; activo: `scale(.97)`; foco: anillo; desactivado: `--color-surface-3` y `--color-text-disabled`, sin sombra, `cursor: not-allowed`; carga: spinner de 16 px en lugar del icono, misma anchura, `aria-busy`; hecho: el icono pasa a check 1,2 s y la etiqueta a su participio («Guardado») |
| Link | texto subrayado (1 px, `text-underline-offset: 3px`) | en línea, botón-enlace | hover: subrayado de 2 px; foco: anillo |
| TextField | etiqueta 13/600 + campo 44 px (radio 12, texto 16) + ayuda o error 13 | texto, fecha, número, con botón interior (clave de la API) | hover: borde `--color-text-3`; foco: borde `--color-focus` + anillo de 3 px al 28 %; error: borde `--color-error-strong` + mensaje con icono, `aria-invalid`, `aria-describedby`; desactivado: `--color-surface-2` |
| Select | como TextField con `chevron-down`; `<select>` nativo estilizado | voz de Listening, género de Writing Part 2 | como TextField |
| SegmentedControl | pista `--color-surface-3` (radio 11, padding 3) + botones 30 px | 2–6 opciones; `role="radiogroup"` | seleccionado: papel con sombra y borde `--color-line`; hover: texto tinta; foco: anillo |
| Switch | pista 40 × 24 + pomo 18 | encendido / apagado, `role="switch"` | encendido: pista `--color-action`, pomo a 16 px (220 ms); desactivado: opacidad .5 |
| Tabs | botones 15/650 + tinta inferior de 2 px que se desplaza | página (Progreso / Logros), panel | seleccionada: texto tinta; tinta con `transform` 220 ms |
| Chip de componente | píldora 26 px: forma 10 px + nombre 13/600 | los cinco | solo lectura; como filtro: seleccionado con borde tinta |
| Pill de estado | píldora 22 px 12/700 | Nuevo (oro), En curso (aviso), Completado (éxito + check), Por conseguir (neutro + candado), Prioridad (contorno tinta) | solo lectura |
| XpTag | píldora 24 px, `--color-xp-tint`, texto `--color-xp-ink` 13/750 | `+40 XP`; apagada si la tarea está hecha | solo lectura |
| Disc | círculo 24 px (o 26 × 20 en cromos), `t-disc` | relleno tinta (nivel), papel (cromo), contorno (hueco, siguiente nivel) | solo lectura |
| Kbd | 22 px, borde y sombra inferior `--color-line-strong`, 12/600 | tecla, combinación | solo lectura |
| Tooltip | 13/18 sobre `--color-text`, radio 10, `--shadow-pop` | arriba / abajo | 500 ms de retardo la primera vez; instantáneo después |
| Menu / Popover | panel papel, radio 12, `--shadow-pop`, elementos de 40 px | menú del avatar | foco gestionado; Esc cierra |
| Dialog | `<dialog>` nativo, radio 24, `--shadow-modal`, fondo `rgb(8 10 30 / .62)` | confirmación (título, texto, Cancelar + acción), subida de nivel, detalle de insignia | foco en la acción segura; Esc cierra; devuelve el foco |
| Sheet (móvil) | hoja inferior con asa, radio 24 arriba | navegador de preguntas, opciones de un hueco, filtros | arrastre para cerrar con velocidad > 0,11 px/ms |
| Toast | icono 32 en pozo de color + título 15/700 + texto 14 + acción sm | éxito, error (con «Reintentar»), insignia (cara de lámina), racha, objetivo | se apila abajo a la derecha (abajo al centro en móvil, sobre la barra); pausa al pasar el ratón; región `aria-live="polite"` |
| Banner | rejilla icono + texto + acción, radio 12 | error, aviso, info | dentro de la página, nunca flotante |
| EmptyState | hueco de 84 px con icono + título `t-h4` + texto + una acción | por pantalla (§9.4) | — |
| Skeleton | bloques `--color-surface-3` con la forma del contenido | texto, anillo, cromo, gráfico, fila | aparece tras 300 ms; mínimo 400 ms |

### 7.2 Progreso y datos

| Componente | Anatomía | Variantes | Estados |
|---|---|---|---|
| ProgressBar | pista 8–10 px `--color-surface-3` + relleno con `scaleX`; `role="progressbar"` con valores | acción, componente (`--bar`), XP (degradado `#E9A500 → --color-xp`) | vacío: solo pista; lleno: relleno completo |
| XpBar | disco de nivel actual + barra XP + disco del siguiente (contorno) + «420 de 800 XP» | barra superior (mini 56 px, sin textos), Logros (completa) | nivel 20: barra llena y «Nivel máximo» |
| Ring | SVG 96 px, pista 9 px, valor con extremo redondeado en el color del componente; centro `t-num-xl` reducido a 28 + «%» | con datos; sin datos (pista discontinua `--color-slot` y «—»); carga (esqueleto circular) | `role="img"` con `aria-label` («Reading: 72 por ciento») |
| ActivityChart | columnas de 24 px con extremo superior redondeado (4 px) sobre línea base; línea discontinua del objetivo en `--color-xp-strong` con etiqueta «Objetivo / 50 XP» a la derecha; hoy rayado | 14 días (Inicio), 30/90 (Progreso) | hover: el resto baja a .45 y aparece tooltip («Lunes, 2 nov: 160 XP, 68 % de acierto, 23 min»); sin datos: estado vacío |
| SkillSmallMultiples | 5 paneles con línea semanal de acierto, eje común 0–100 %, título con forma | 30 días, 90 días, todo | panel sin datos: «Aún sin datos» |
| Heatmap | calendario de 16 semanas, celdas de 14 px, radio 3; rampa de una sola tinta (`--color-data` de 15 % a 100 %) | — | celda de hoy con contorno; tooltip con fecha y XP |
| AnswerStrip | una raya de 2 × 18 px por respuesta en primer intento, en orden: tinta si correcta, `--color-error-strong` si no (más altura: 18 frente a 12 px para no depender del color) | por componente | tooltip con la pregunta y la fecha |
| CambridgeScale | nota global en `t-display` sobre un triángulo; barra de bandas 122–190 (sin certificado rayado, Nivel B1, B2 grado C, B2 grado B, C1 grado A; rampa de una tinta con texto de la banda elegido por contraste); línea de aprobado en 160; debajo, un carril por componente con su forma y su nota | completa (informe), compacta (catálogo) | global parcial (faltan componentes): triángulo con contorno y «parcial»; nota < 122: «< 122 (no se informa)»; siempre la etiqueta «Estimación» |
| Table | filas de 48 px, cabecera 12/600 `--color-text-3`, cifras tabulares a la derecha | informe de simulacro, desglose de XP | ordenable si tiene más de 8 filas |

### 7.3 Álbum y gamificación

| Componente | Anatomía | Variantes | Estados |
|---|---|---|---|
| Sticker | §5.3 | `component`, `paper`, `ink`, láminas, `gold-level`; S, M, L | conseguido, nuevo, hover, foco |
| Slot | §5.3 | S, M; con o sin progreso | reposo, foco (muestra criterio o «Siguiente: Empezar») |
| AlbumPage | título de página (`t-h3`), chip de componente, «2 de 3», rejilla de cromos y huecos | página de tipo, Teoría, Simulacros, Insignias | completa: el título lleva un check de éxito |
| AlbumStrip (Inicio) | «31 de 93 cromos», barra, 6 últimos cromos S + 2 huecos de las tareas del plan | — | sin cromos: 8 huecos numerados con «Tu primer cromo sale de la primera tarea» |
| StreakChip | llama 20 px + número `t-num` + «días» | barra superior | sin racha: llama en contorno y «0»; en riesgo: contorno |
| StreakWeek | 7 casillas de 30 px (L–D): hecha (tinta con check), hoy (anillo oro de 2 px), futura o sin estudio (discontinua) | panel de Inicio | — |
| XpChip | moneda + total `t-num` + minibarra + disco de nivel, píldora de 40 px | barra superior; cabecera de reproductor (sin minibarra) | destino del vuelo de XP: late al recibir |
| LevelUpDialog | §6.4 | — | saltado (estado final) |
| XpFly | ficha de 30 px oro con moneda y «+N XP» 15/850 | — | en portal, `aria-hidden`; el anuncio va en el feedback |

### 7.4 Práctica y examen

| Componente | Anatomía | Variantes | Estados |
|---|---|---|---|
| PlayerHeader | salir (icono x) + migas 13 + título 17/700 + navegador + derecha (temporizador o XP, marcar) | práctica, repaso, mini-test, simulacro | sticky; en móvil el navegador baja a una fila completa |
| QuestionNavigator | chips de 34 px (44 con puntero grueso) con el número en `t-num` | por parte (8, 6 o 10) o por paper (52 o 30, agrupados por Part, en hoja en móvil) | sin responder (contorno), respondida (tinta), actual (borde foco + halo), marcada (esquina `--color-warning-strong`), correcta (éxito), incorrecta (error); flechas para moverse e Intro para ir |
| TimerChip | reloj + `mm:ss` en `t-num` dentro de píldora de 34 px | cuenta atrás (simulacro), transcurrido (práctica, gris), cuenta atrás de fase (Speaking) | normal, aviso (≤ 5 min), crítico (≤ 1 min), en pausa (contorno); `role="timer"` sin anunciar cada segundo |
| Option | fila de 52 px: tecla de letra (30, radio 8) + texto `t-en-option` + icono de estado 22 | A–D (Part 1, 5, Listening 1 y 4 usan A–C), seleccionable antes de comprobar en examen | reposo, hover, foco, seleccionada (borde tinta, tecla tinta), correcta (éxito, tecla `--color-success-solid`, check dibujado), incorrecta (error, x), atenuada (.55 tras responder), desactivada (`aria-disabled`) |
| GapToken (en línea) | disco de número 20 px + palabra o espacio de 5,5 ch, fondo `--color-surface-2`, subrayado inferior 2 px | MC (Part 1: muestra la opción elegida), texto (Part 2, 3, Listening 2: es un `<input>`), raíz (Part 3: lleva la palabra raíz en mayúsculas detrás del campo, Literata 600 13 px, `--color-text-2`) | vacío, actual (contorno 2 px foco y fondo foco al 12 %), con texto, correcto (fondo éxito, palabra en éxito), incorrecto (lo escrito tachado en error + la correcta en éxito), revelado (respuesta modelo en `--color-text-2`) |
| KwtField | frase original + KEY WORD + segunda frase con un campo largo (16 ch) | — | contador en vivo «3 palabras, incluye NEED» (éxito) / «6 palabras: usa entre 2 y 5» (error) / «falta NEED» (aviso); tras corregir: «2 de 2», «1 de 2» o «0 de 2» y, si `canAccept`, el enlace «Marcar mi respuesta como válida» |
| SentenceBank (Part 6) | lista de 7 frases A–G (una sobra) en el panel | — | libre, colocada (atenuada con el número del hueco), seleccionada; colocar: elegir hueco y frase (clic o tecla A–G); arrastrar como atajo con ratón |
| MatchSelect (Part 7, Listening 3) | segmentado de letras A–E (o A–H) por afirmación o hablante | — | pulsar una letra resalta su sección en el texto |
| ExplanationPanel | icono + título («Correcto.» / «No es esa…») + explicación en español con el inglés en Literata cursiva + etiqueta XP | éxito, error | anunciado en `aria-live="polite"` |
| AudioPlayer | reproducir/pausa (48), desde el principio, velocidad (0,85× · 1×), progreso por frases («frase 12 de 34»), hablante actual, «Escucha 1 de 2» | práctica (controles completos, transcripción tras responder), examen (automático, sin pausa ni transcripción, 5 s entre pasadas) | cargando voces, sin voz inglesa (banner con instrucciones), reproduciendo, en pausa, terminado |
| Recorder | botón de grabar de 64 px (punto `--color-error-solid`), anillo de cuenta atrás de la fase, medidor de nivel de 5 barras, reproducir la grabación, borrar (confirma) | Speaking Part 1–4 | idle, pidiendo permiso, grabando (anillo y punto que late 1 s), parando, lista, error (permiso denegado: se puede hacer la parte y autoevaluarse sin grabar) |
| PhaseTimer | anillo de 120 px con `mm:ss` y nombre de fase | P1 20 s por pregunta, P2 60 s + 30 s, P3 15 s lectura + 120 s conversación + 60 s decisión, P4 40 s por pregunta (ARCHITECTURE.md §8.13) | aviso a los 10 s; crítico a los 5 s |
| WritingEditor | enunciado en panel (Literata) + `<textarea>` `t-en-body` a 66 ch con interlínea 30 + barra lateral | Part 1 (essay con las dos notas y «(your own idea)»), Part 2 (artículo, email, carta, informe o reseña) | guardado automático («Guardado hace 5 s», «Guardando…», «Sin servidor: copia local»); contador; desactivado tras entregar |
| WordCount | píldora 30 px con número tabular | por debajo de 140 (aviso: «96 palabras, faltan 44»), 140–190 (éxito con check), por encima (error: «204 palabras, sobran 14») | en vivo, sin anunciar cada pulsación (anuncio al cruzar 140 y 190) |
| RubricRow | criterio 15/700 + pregunta guía 14 `--color-text-3` + segmentado 0–5 | Writing: Content, Communicative Achievement, Organisation, Language. Speaking: Grammar and Vocabulary, Discourse Management, Pronunciation, Interactive Communication, Global Achievement | sin elegir, elegido, error («Puntúa los cuatro criterios») |
| AiFeedbackPanel | título «Feedback con IA», estado, resultado por criterio con citas en Literata | — | sin clave (lleva a Ajustes), sin consentimiento (interruptor y explicación), listo, cargando (esqueleto + «Leyendo tu redacción…», hasta 150 s), resultado, error («No disponible ahora»), sin conexión |
| Flashcard | tarjeta de 320 × 216 (móvil: ancho completo), radio 18, `--shadow-raise`; frente: chip «Adjetivo, B2» + palabra `t-en-word` + IPA; dorso: significado 22/700 + ejemplo en cursiva | — | frente, dorso, calificada (sale hacia la izquierda 220 ms) |
| GradeButtons | 4 botones de 56 px con etiqueta y vencimiento | Otra vez, Difícil, Bien, Fácil; el vencimiento sale de la regla Leitner (tarjeta nueva: hoy, mañana, 3 días, 7 días) | aparecen tras girar; teclas 1–4 |
| TaskRow | estado (círculo 24: discontinuo pendiente, éxito con check hecho, progreso «8 de 20») + título 16/650 + subtítulo con forma + minutos a la derecha + XpTag | práctica, repaso, vocabulario, Writing, Speaking, teoría, simulacro, descanso | hover: fondo `--color-surface-2`; hecha: título tachado en `--color-text-3` y etiqueta apagada; la fila entera es un enlace |
| ResultsSummary | título, nota `t-display` + texto, escenario del cromo, desglose de XP (`rewards.items[].labelEs`), acciones | tarea, mini-test, paper de simulacro | con fallos: «Repasar los fallos» |
| CommandPalette | campo de 56 px + grupos (Teoría, Práctica con número de cromo, Vocabulario, Ir a) + pie con teclas | — | sin resultados; cargando (150 ms de espera); patrón `combobox`/`listbox` |

---

## 8. Pantallas

Rutas de ARCHITECTURE.md §8.3. Cada pantalla tiene un titular que dice algo, una acción principal y sus estados de carga (esqueleto), vacío (§9.4) y error (banner o `ErrorBoundary`).

### 8.0 Primer arranque (`/welcome`)

Pantalla completa sobre papel, sin raíl. Tres pasos en una sola columna de 480 px, con el cromo dorado de la marca arriba:

1. «¿Cómo te llamas?» (campo de nombre).
2. «¿Cuándo es tu examen?» (fecha) con «Aún no lo sé» como enlace.
3. «¿Cuánto quieres estudiar al día?» (segmentado 30 · 50 · 80 · 120 XP, con «≈ 1 tarea», «≈ 2 tareas»…).

Si hubo importación de la v1, un banner informativo: «Hemos traído tu racha y tu fecha de la versión anterior.» Botón final: «Empezar».

### 8.1 Inicio (`/`)

```text
┌─ page (máx. 1120) ─────────────────────────────────────────────────────────────┐
│ Faltan 128 días.                                    ┌ Objetivo de hoy ───────┐ │
│ Hoy toca reforzar Use of English.                   │ 35  de 50 XP   +15 XP  │ │
│ Tu plan dura 25 minutos.                            │ ▓▓▓▓▓▓▓▓▓▓▓░░░░        │ │
│ Jueves, 5 de noviembre. Examen el sábado 13 de      │ Un set de Open cloze…  │ │
│ marzo de 2027.   Cambiar fecha                      │ ── Racha de 13 días ── │ │
│ [▶ Empezar el plan de hoy] [Repasar 12 errores]     │ [✓][✓][✓][✓][ ][ ][ ] │ │
│                                                     └────────────────────────┘ │
│ Plan de hoy ──────────────────── 4 tareas, 25 min   Tu álbum ─────────── Abrir │
│ ○ Open cloze: The night shift  ◆ UoE, Part 2  8 min  +40 XP   31 de 93 cromos  │
│ ○ Repasa 12 errores            Repaso         6 min  +24 XP   ▓▓▓▓░░░░░░░      │
│ ● 10 palabras nuevas           Vocabulario    5 min  +20 XP   [004][014][022]… │
│ ○ Compara dos fotos            ▬ Speaking, 2  6 min  +30 XP   [005] [059]      │
│                                                                                │
│ Destrezas ─────────────── Acierto en el primer intento, últimos 30 días         │
│ (72) Reading   (52) Use of English   (62) Writing   (66) Listening   (58) Speak.│
│                                                                                │
│ Actividad ─────────── XP por día, últimos 14 días   Dónde reforzar             │
│ ▁▆▇▅▁█▆▁▇█▄▇▆▒ - - - - objetivo 50 XP              ◆ Use of English  52 %      │
│ Has cumplido el objetivo 10 de los últimos 13 días. Part 4 baja tu media…      │
│                                                     [Practicar Part 4]         │
└────────────────────────────────────────────────────────────────────────────────┘
```

| Bloque | Contenido | Interacción |
|---|---|---|
| Titular (8 col) | `t-h1` según la fase del plan (ARCHITECTURE.md §6.9); entradilla `t-lead` con el componente foco y los minutos; metadatos con la fecha y «Cambiar fecha» | «Empezar el plan de hoy» abre la primera tarea pendiente; el secundario va a la cola de errores si hay |
| Objetivo y racha (4 col, pozo) | `t-num-xl` con XP de hoy y objetivo, XpTag con lo que falta, barra XP, pista de qué basta para cumplirlo; StreakWeek y frase de racha | al cumplirse: toast + confeti S |
| Plan de hoy (8 col) | TaskRow por ítem (máximo 6) con minutos y XP estimada | la fila entera navega a `route`; «Regenerar plan» en el menú de la sección |
| Tu álbum (4 col) | AlbumStrip; los 2 huecos son los cromos de las tareas del plan | clic en un cromo: abre Logros en su página |
| Destrezas (12 col) | 5 anillos con nombre, forma y recuento; el foco lleva la píldora «Prioridad» | clic: Progreso filtrado por componente |
| Actividad (8 col) | ActivityChart de 14 días + frase resumen | hover/foco: tooltip; «Ver como tabla» para lectores de pantalla |
| Dónde reforzar (4 col) | pozo con `--skill-<foco>-tint`, nombre con forma, `t-num-xl`, frase con el tipo de tarea más débil, botón secundario | lleva a la siguiente tarea de ese tipo |

**Titulares por fase**

| Fase | Titular | Entradilla |
|---|---|---|
| sin fecha | «¿Cuándo es tu examen?» | selector de fecha en línea + «Lo decido más tarde» |
| > 60 días | «Faltan 128 días.» | «Hoy toca reforzar {componente foco}. Tu plan dura {n} minutos.» |
| 15–60 | «Faltan 32 días.» | «Toca afianzar: {componente foco} y un repaso de errores.» |
| 1–14 | «Faltan 9 días.» | «Recta final. Hoy, {tarea principal}.» |
| hoy | «Hoy es el examen.» | «Repasa la guía, descansa y confía en lo que has trabajado.» |
| pasada | «Tu examen fue el 19 de septiembre.» | «¿Tienes nueva fecha?» + botón «Elegir fecha» |

Móvil: una columna en este orden: titular, acciones, objetivo y racha, plan, álbum, destrezas (2 columnas), actividad, dónde reforzar.

### 8.2 Plan de hoy (`/plan`)

Lista completa de TaskRow con progreso por ítem, total de minutos y XP estimada a la derecha del título («6 tareas, 52 min, ≈ 310 XP»), botón «Regenerar plan» (conserva lo hecho) y una línea que explica por qué toca cada cosa en `t-small` («Use of English es tu componente más bajo»).

### 8.3 Teoría

**Índice (`/theory`)**: dos grupos con filete. «Guías del examen» (4 filas con la forma del componente) y «Gramática B2» (14 filas). Cada fila: título 16/650, resumen 14 `--color-text-3`, estado a la derecha (Sin leer / Leída / cromo S del mini-test con su nota). Filtro de texto arriba.

**Ficha (`/theory/:topicId`)**: maquetación de artículo en 8 + 4.

```text
┌ 8 col ─────────────────────────────────────────────┬ 4 col (sticky) ────────────┐
│ Condicionales                     ← t-h2           │ En esta ficha              │
│ Conditionals                      ← Literata cursiva│  Cuándo se usan           │
│ Cuándo se usan  (t-h3)                             │  Formas                    │
│ texto en español, 16/26                            │  Ejemplos                  │
│ Formas: tabla (estructura, uso, ejemplo)           │  Errores típicos           │
│ Ejemplos: Literata cursiva, estructura en 600      │ [Hacer el mini-test (8)]   │
│ Errores típicos: pozo con ✗ tachado → ✓ correcto   │ ■ ◆ Aparece en Part 1, 4   │
│ Para el examen: partes donde aparece (chips)       │ cromo 081 (hueco o nota)   │
└────────────────────────────────────────────────────┴────────────────────────────┘
```

Al llegar al final se marca como leída (XP de teoría). El mini-test usa el reproductor (`/practice/task/:taskId?mode=minitest`); aprobado (≥ 80 %), su cromo `paper` se pega en la página Teoría.

### 8.4 Práctica

**Catálogo (`/practice?paper=`)**: pestañas por paper (Reading and Use of English, Listening, Writing, Speaking). Cada parte es una página del álbum:

```text
Part 1  Multiple-choice cloze              ■ Reading        2 de 3     ~12 min por tarea
[001  8/8] [002  7/8] [003  hueco]                                   [Empezar 003]
Part 2  Open cloze                         ◆ Use of English  1 de 3
[004  6/8] [005  hueco] [006  hueco]                                 [Empezar 005]
```

En reposo, cada cromo muestra número y nota; con foco o hover, la línea de datos (fecha y mejor nota) sin desplazar nada. El botón de cada parte abre la siguiente tarea sin hacer. Writing y Speaking muestran sus tareas con el género o la parte.

**Reglas comunes de los reproductores** (`/practice/task/:taskId`): modo foco; cabecera con migas, título, navegador y XP; en práctica la corrección es inmediata por pregunta (opción pulsada o Intro en un hueco de texto); en simulacro no hay corrección hasta entregar el paper. «Comprobar» con huecos vacíos pide confirmación. Campos con `spellCheck={false}`, `autoComplete="off"`, `autoCapitalize="off"`, `autoCorrect="off"`. Teclas: 1–4 o A–D, ← →, Intro, F para marcar.

**a. Use of English Part 1–3: texto continuo con 8 huecos**

```text
┌ [×] Práctica / Reading and Use of English / Part 1 ── [1][2][3][4][5][6][7][8] ── (● 3160 XP) ┐
├────────────────────────────────────────────────┬───────────────────────────────────────────┤
│ For questions 1–8, read the text below…  (rúbrica)│ Hueco 3 de 8                ■ Reading │
│ The return of the handwritten letter (t-en-title)│ ┌ a letter cannot be sent in the     ┐  │
│ In an age of instant messages, it might seem   │ └ (3) ____ of the moment;             ┘  │
│ strange that handwritten letters are [1 making]│ [A] heat                                  │
│ a comeback… sent in the [3 ___] of the moment… │ [B] warmth                                │
│                                                │ [C] fire                                  │
│                                                │ [D] temperature                           │
│                                                │ ┌ ✓ Correcto.  +10 XP ──────────────┐    │
│                                                │ │ «In the heat of the moment» es…   │    │
│                                                │ └───────────────────────────────────┘    │
│                                                │ 1–4 o A–D        [‹ Anterior] [Siguiente ›]│
└────────────────────────────────────────────────┴───────────────────────────────────────────┘
```

- Part 1: el panel muestra la frase del hueco con el hueco resaltado y las 4 opciones; el hueco del texto refleja la elección.
- Part 2: el hueco del texto es un campo; el panel muestra la frase, la pista «Una palabra» y, tras Intro, el feedback.
- Part 3: igual que Part 2, con la palabra raíz en mayúsculas detrás del campo y repetida en grande en el panel.
- Móvil: el texto ocupa la pantalla; el panel es una hoja inferior que se abre al tocar un hueco.

**b. Part 4: key word transformation**

```text
Ítem 3 de 6                                                  ◆ Use of English
It's not necessary for you to finish the report today.        ← t-en-stem
NEED                                                          ← Literata 600, tracking .04em
You [ don't need to                         ] finish the report today.
✓ 3 palabras, incluye NEED      Entre 2 y 5 palabras, sin cambiar la palabra clave.
[Comprobar]
Tras corregir: «2 de 2» · «1 de 2: te falta…» · «Marcar mi respuesta como válida» (si se puede aceptar)
```

**c. Reading Part 5–7: texto largo en vista dividida**

```text
┌ texto (7 col, scroll propio, cabecera fija) ───────┬ preguntas (5 col, scroll propio) ─┐
│ The day I learned to listen        (t-en-title)    │ 31  What does the writer suggest…│
│ standfirst en Literata cursiva                     │   (A) …  (B) …  (C) …  (D) …      │
│ Primera letra capitular de 3 líneas; párrafos      │ 32  …                              │
│ numerados al margen solo si el examen los numera   │                                    │
└────────────────────────────────────────────────────┴────────────────────────────────────┘
```

- Part 5: opciones A–D por pregunta; al corregir, se resalta en el texto la evidencia (`evidence`) con subrayado de 2 px en `--color-success-strong`.
- Part 6: el texto tiene 6 huecos de frase (franja punteada de una línea con el número); el panel es el banco de 7 frases A–G. Elegir hueco → elegir frase; la frase colocada aparece en el texto en Literata 400 sobre `--color-surface-2`.
- Part 7: secciones A–E con cabecera fija dentro del texto; el panel tiene 10 afirmaciones con MatchSelect.
- Móvil: pestañas «Texto» y «Preguntas 1–6» (con contador de respondidas). Cambiar de pestaña conserva la posición de cada una.

**d. Listening (Part 1–4)**

```text
┌ Listening, Part 2 ── Escucha 1 de 2 ───────────────────────────────────────┐
│ [▶ Reproducir] [↺ Desde el principio]   Velocidad [0,85×][1×]               │
│ ▓▓▓▓▓▓▓▓▓░░░░░░░░░  frase 12 de 34          Hablando: Woman                 │
├─────────────────────────────────────────────────────────────────────────────┤
│ 9  The speaker first became interested in birds as a [__________].          │
│ 10 …                                                                         │
│ [Ver transcripción]  ← disponible tras responder todo                       │
└─────────────────────────────────────────────────────────────────────────────┘
```

Part 1 agrupa por extracto (contexto + pregunta + 3 opciones, un reproductor por extracto). Part 3 muestra las 8 opciones y 5 hablantes con MatchSelect. La transcripción se abre en un panel con el hablante en Archivo 13/700 y el texto en Literata, resaltando la frase de la respuesta. En simulacro: reproducción automática, dos pasadas con 5 s entre ellas, sin controles ni transcripción.

**e. Speaking (Part 1–4)**

```text
Speaking, Part 2: Long turn                                   ▬ Speaking
┌ A ──────────────────────┐  ┌ B ──────────────────────┐
│ lámina de pictogramas    │  │ lámina de pictogramas    │
│ People studying in a     │  │ A family cooking at home │
│ library                  │  │                          │
└──────────────────────────┘  └──────────────────────────┘
Why might people choose to learn in these different places?     ← t-en-stem
        ( ◔ 0:42 )   Tu turno largo, 1 minuto      [■ Parar]
Siguiente fase: respuesta de 30 s a la pregunta del compañero.
```

Flujo por parte: preparación (enunciado del examinador leído por TTS si hay voz), fases con PhaseTimer y Recorder, reproducción de la grabación, autoevaluación (RubricRow × 5) y lenguaje útil plegable. Part 3: pregunta central en el centro y los 5 `prompts` alrededor (diagrama radial con líneas finas), las `partnerLines` como burbujas del «compañero» que la TTS puede decir. Sin micrófono: aviso y se puede hacer la parte y autoevaluarse.

**f. Writing (`/writing/task/:taskId`)**

```text
┌ Writing, Part 1: Essay ──────────────────────────────────── Guardado hace 5 s ┐
│ In your English class you have been talking about… (Literata)                 │
│ Notes: 1. cost  2. the environment  3. … (your own idea)                       │
├─────────────────────────────────────────────┬─────────────────────────────────┤
│ editor (Literata 18/30, 66 ch)               │ [162 palabras, dentro del rango]│
│                                              │ Lista de comprobación           │
│                                              │ Lenguaje útil                   │
│                                              │ [Entregar]                      │
└──────────────────────────────────────────────┴─────────────────────────────────┘
```

Part 2: antes del editor, elección del género (artículo, email, carta, informe, reseña) con el lector y el registro. Entregar pide confirmación si está fuera de 140–190. Tras entregar (`/writing/submission/:id`): autoevaluación con 4 RubricRow, después el modelo con comentario (en paralelo: tu texto | modelo en escritorio, pestañas en móvil) y el AiFeedbackPanel opcional.

**g. Resultados**

```text
Set completado                                           ← t-h2
7  de 8 correctas, 88 % de acierto                       ← t-display + t-lead
┌ escenario (pozo, 240 px) ─────────────────────────────────────┐
│     cromo 002 grande → se pega en la página de Part 1          │
│     [001 8/8] [002 ✦] [003 hueco]                              │
└────────────────────────────────────────────────────────────────┘
Cromo 002 pegado en la página de Part 1.
+77 XP: 7 aciertos en primer intento (70), 1 fallo (2), tarea terminada (5)
[Repasar el fallo]  [Siguiente tarea]  [Volver a Práctica]
```

Lista de preguntas con su estado y explicación desplegable. Si no es el primer intento, no hay cromo nuevo: «Tu mejor nota sigue siendo 8/8».

### 8.5 Simulacros

**Catálogo (`/exams`)**

```text
Simulacros
Simulacro 1                                Mejor nota: —            [Empezar]
  Reading and Use of English   75 min      Sin empezar
  Writing                      80 min      Sin empezar
  Listening                    40 min      Sin empezar
  Speaking                     14 min      Sin empezar
Simulacro 2                                Mejor nota: 168 (estimación)  [Repetir]
  Reading and Use of English   75 min      Entregado, Reading 171, UoE 158
  …
```

Antes de empezar, un diálogo con el modo («Modo examen: sin pausa» por defecto, «Modo práctica: con pausa») y la duración total. Una sesión en curso muestra «Reanudar: Listening, 31:10 restantes».

**Ejecución (`/exams/session/:sessionId`)**: modo foco. Cabecera: «Simulacro 1 / Reading and Use of English / Part 3», TimerChip de cuenta atrás, navegador (52 o 30 preguntas agrupadas por parte; en móvil, hoja), marcar y «Entregar paper». El cuerpo usa los mismos reproductores sin corrección. Avisos a 10, 5 y 1 min (anuncio en `role="status"`). Entregar pide confirmación con lo que falta: «Te quedan 12 preguntas sin responder y 14 minutos». Al llegar a 0 se entrega solo y se avisa. Writing pide autoevaluación tras entregar; Speaking se autoevalúa al final.

**Informe (`/exams/session/:sessionId/report`)**: CambridgeScale completa con la etiqueta «Estimación», tabla por componente (escala y bruto: «Reading 171, 28 de 42»), tabla por parte, tiempo usado, cromo `ink` pegándose en la página Simulacros, confeti L la primera vez y acciones «Repasar fallos (14)» y «Ver respuestas». Si falta la autoevaluación de Writing o Speaking: nota global parcial y un aviso con el enlace para completarla.

### 8.6 Repaso (`/review`)

```text
Repaso
┌ Errores para hoy ─────────────┐  ┌ Vocabulario para hoy ──────────┐
│ 12                            │  │ 24  (10 nuevas)                │
│ ▣ cajas 1 ▓▓▓▓ 2 ▓▓ 3 ▓ 4 ░   │  │ mazos: Phrasal verbs, …        │
│ [Empezar errores]             │  │ [Empezar tarjetas]             │
└───────────────────────────────┘  └────────────────────────────────┘
Retirados esta semana: 6
```

La sesión de errores (`/review/errors/play`) reutiliza el reproductor con una pregunta por pantalla y su contexto mínimo; tras responder: «Vuelve en 3 días» o «Retirada: ya no volverá». Sin pendientes: estado vacío de §9.4.

### 8.7 Vocabulario (`/flashcards`)

Lista de mazos (3 × 40 tarjetas): título, recuentos «Nuevas hoy», «Para repasar», «Dominadas» y botón. Sesión (`/flashcards/:deck`): contador «12 de 34» y barra arriba; Flashcard en el centro; Espacio gira; GradeButtons con 1–4. Al terminar: resumen con XP y tarjetas por caja.

### 8.8 Progreso (`/progress`)

```text
Progreso                                         [30 días] [90 días] [Todo]
Cinco componentes ─────────────────────────────────────────────────────────
■ Reading          ▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░  72 %   186 respuestas   escala ≈ 171
◆ Use of English   ▓▓▓▓▓▓▓▓▓▓░░░░░░░░░  52 %   112                ≈ 158
…
Tendencia (5 pequeños múltiplos)     Dónde reforzar (componente + tipo de tarea)
Calendario de estudio (16 semanas)   Tira de respuestas (cada raya, una respuesta)
Simulacros: nota estimada por intento sobre la escala
Tiempo estimado: 6 h 40 min este mes
```

Cada gráfico tiene título que dice la conclusión («Use of English sube 6 puntos este mes») y «Ver como tabla».

### 8.9 Logros (`/achievements`)

```text
Nivel 7, Oído fino                             3120 XP
(7) ▓▓▓▓▓▓▓▓▓▓░░░░░░░░ (8)   420 de 800 XP. Siguiente: Voz segura
[Álbum] [Insignias]
Álbum: páginas por tipo (§7.3) con huecos y cromos; índice lateral de páginas con «2 de 3».
Insignias: 25 cromos de lámina o huecos, números 01–25, en el orden de ARCHITECTURE.md §6.6.
```

Clic o Intro en una insignia: diálogo con el cromo L, criterio, progreso y fecha de desbloqueo. Filtro: Todas, Conseguidas, Por conseguir.

### 8.10 Ajustes y perfil (`/settings`)

Columna de 640 px con secciones separadas por filetes:

| Sección | Controles |
|---|---|
| Perfil | Nombre; fecha del examen (con «Quitar fecha»); objetivo diario (segmentado o campo: múltiplos de 10 entre 10 y 200) |
| Apariencia | Tema: según el sistema, claro, oscuro (segmentado con iconos); Animaciones: según el sistema, completas, reducidas; interruptor «Confeti» |
| Listening | Voz inglesa (select con «Probar voz»); velocidad por defecto 0,85× o 1× |
| Feedback con IA | Clave de la API: campo de solo escritura enmascarado («sk-ant-••••3F9a», «Guardada en el servidor. Solo se muestran los últimos 4 caracteres») con «Cambiar», «Probar» y «Quitar» (confirma); interruptor de consentimiento con el texto «Tu redacción se envía a Anthropic para generar el feedback. No se envía nada más.» |
| Atajos | lista de atajos (§10.2) |
| Acerca de | versión, ubicación de los datos y de la copia diaria (solo lectura) |

Cada cambio se guarda al momento con toast «Guardado»; los errores van debajo del campo.

### 8.11 Búsqueda

**Paleta (Ctrl K, `/` o el botón)**: diálogo de 640 px a 12 vh del borde superior, sin animación. Grupos: Teoría, Práctica (con disco del número de cromo), Vocabulario e «Ir a». Coincidencias resaltadas con fondo `--color-xp-tint` (el servidor marca `⟦ ⟧`). `#052` salta a ese cromo. Pie con las teclas. Sin resultados: «Sin resultados para «xyz». Prueba con un tema de gramática o un número de cromo, como #012.» «Ver todos» abre `/search?q=`, que muestra los mismos grupos a página completa.

### 8.12 Pruebas (`/sandbox`)

El campo de pruebas del usuario se queda tal cual en su lógica y solo se reviste con los tokens: título `t-h2` «Pruebas», entradilla «Tu campo de pruebas: experimenta aquí lo que vas aprendiendo.», un panel con el contador de ejemplo (cifra `t-num-xl`, botón primario «Sumar 1») y el código en `--font-code` sobre `--color-surface-2`. Una nota en `t-small`: «Lo que hagas aquí no cuenta para tus estadísticas.»

### 8.13 Estados globales

| Estado | Diseño |
|---|---|
| Servidor caído | `ServerDownScreen` a pantalla completa sobre papel: hueco con `plug`, «No puedo conectar con Learnish», «¿Has cerrado la ventana negra del lanzador? Vuelve a abrir LEARNISH.bat. Lo intento de nuevo cada 3 segundos.», botón «Reintentar ahora». Al volver, desaparece con fundido. |
| Carga | esqueletos con la forma del contenido tras 300 ms; nunca un spinner en mitad de la página |
| Vacío | §9.4: hueco + titular + frase + una acción |
| Error de pantalla | `ErrorBoundary`: «Algo se ha roto en esta pantalla», «Tus datos están a salvo.», «Volver a intentarlo» e «Ir a Inicio» |
| Sección en camino | «Esta sección está en camino.» con un hueco y «Ir a Inicio» |
| 404 | «Esta página no existe.» + «Ir a Inicio» |
| Toasts | §7.1; región `aria-live="polite"` |
| Subida de nivel | §6.4 |
| XP volando | §6.3; nunca durante un simulacro |
| Confeti | §6.5 |
| Corrección | §6.3 (acierto y fallo) y ExplanationPanel |
| Sin voz inglesa | banner de aviso en Listening con los pasos de Windows (Configuración, Hora e idioma, Voz) |
| Sin micrófono | banner en Speaking: «No tengo acceso al micrófono. Permítelo en la barra de direcciones y vuelve a intentarlo. También puedes hacer la parte sin grabar.» |

---

## 9. Copy

### 9.1 Voz

Un buen profesor que te conoce: cercano, directo y concreto, sin infantilizar. Español de España, de tú. Celebra el esfuerzo con datos, no con adjetivos.

### 9.2 Reglas

| Regla | Así | No así |
|---|---|---|
| Minúscula inicial en todo | «Plan de hoy» | «PLAN DE HOY», «Plan De Hoy» |
| Botón = verbo + objeto, y la misma acción se llama igual en todo el flujo | «Entregar» → toast «Entregado» | «Enviar» y luego «Submitted» |
| Errores: qué pasó y qué hacer, sin disculpas | «No se ha guardado tu respuesta. El servidor no responde; la guardo en cuanto vuelva.» | «¡Ups! Algo salió mal» |
| Una exclamación como mucho, y solo en hitos | «¡Nivel 8!» | «¡¡Genial!! ¡Sigue así!» |
| Sin emojis en la interfaz | icono del sprite | 💪 🔥 |
| Sin flechas pegadas al texto de botones o enlaces | «Empezar» | «Empezar →» |
| Sin cadenas de metadatos con puntos medios | «Use of English, Part 2» | «Use of English · Part 2» |
| Sin género para hablar del usuario | «Llegas con el plan al día» | «Estás preparado» |
| Papers y partes con su nombre oficial en inglés | «Reading and Use of English, Part 4» | «Lectura y uso del inglés, parte 4» |
| Cifras concretas | «Te faltan 15 XP» | «Ya casi lo tienes» |
| Plurales correctos | «1 día», «13 días» | «1 días» |

### 9.3 Glosario de la interfaz

cromo, álbum, hueco, página (del álbum), tarea, set (solo para los de Use of English), parte (en prosa) / Part (en etiquetas), prueba (cada paper del examen), simulacro, XP, nivel, racha, objetivo diario, plan de hoy, insignia (en Logros también «cromo de lámina»), repaso, tarjeta, nota estimada, escala Cambridge, autoevaluación, feedback con IA, modo examen, modo práctica.

### 9.4 Muestras

**Celebraciones**

| Momento | Texto |
|---|---|
| Acierto | «Correcto.» + explicación |
| Fallo | «No es esa. La respuesta correcta es D, *make*.» + explicación |
| Tarea perfecta | «8 de 8. Tarea perfecta.» |
| Cromo | «Cromo 002 pegado en la página de Part 1.» |
| Objetivo diario | «Objetivo de hoy cumplido. +15 XP.» |
| Racha | «Racha de 13 días. Vuelve mañana para llegar a 14.» |
| Insignia | «Insignia desbloqueada. Imparable: 30 días seguidos. Oro, +100 XP.» |
| Nivel | «¡Nivel 8!» / «Ya eres «Voz segura». Llevas 3500 XP y el nivel 9 está a 900 XP.» |
| Simulacro | «Simulacro terminado. Nota estimada: 168, B2 (grado C).» |
| Mejor marca | «Nueva mejor nota en Part 4: 6 de 6.» |

**Errores**

| Situación | Texto |
|---|---|
| No se guardó | «No se ha guardado tu redacción. El servidor no responde; la guardo en cuanto vuelva.» [Reintentar] |
| IA no disponible | «El feedback con IA no está disponible ahora. Tu redacción está guardada; vuelve a pedirlo en unos minutos.» |
| Sin clave | «Para pedir feedback con IA, añade tu clave de la API en Ajustes.» [Ir a Ajustes] |
| Clave inválida | «La clave no funciona. Revisa que la has copiado entera.» |
| KWT largo | «Tu respuesta tiene 6 palabras. Usa entre 2 y 5.» |
| Falta la palabra clave | «Tu respuesta no incluye NEED.» |
| Objetivo fuera de rango | «Elige un múltiplo de 10 entre 10 y 200 XP.» |
| Fecha pasada | «Esa fecha ya ha pasado. Elige una a partir de mañana.» |

**Estados vacíos**

| Pantalla | Titular | Frase | Acción |
|---|---|---|---|
| Repaso de errores | «No tienes errores pendientes» | «Cuando falles una pregunta, vendrá aquí para que la repases justo antes de olvidarla.» | Ir a Práctica |
| Vocabulario | «Hoy no te toca ninguna tarjeta» | «Vuelve mañana o adelanta 10 palabras nuevas.» | Adelantar 10 palabras |
| Progreso | «Aún no hay datos» | «Termina tu primera tarea y aquí verás tu evolución.» | Empezar el plan de hoy |
| Álbum (página) | «Ningún cromo en esta página» | «Termina una tarea de esta parte y su cromo se pegará aquí.» | Empezar {tarea} |
| Simulacros (historial) | «Aún no has hecho ningún simulacro» | «Son 3 h 30 min. Busca una tarde tranquila.» | Ver simulacros |
| Búsqueda | «Sin resultados para «xyz»» | «Prueba con un tema de gramática o un número de cromo, como #012.» | — |

**Confirmaciones**

| Acción | Título | Texto | Botones |
|---|---|---|---|
| Comprobar con huecos vacíos | «¿Comprobar ya?» | «Te quedan 2 huecos vacíos y contarán como fallo.» | Seguir respondiendo · Comprobar |
| Entregar paper | «¿Entregar Reading and Use of English?» | «Te quedan 12 preguntas sin responder y 14 minutos.» | Revisar · Entregar |
| Salir del simulacro | «¿Salir del simulacro?» | «Podrás reanudarlo donde lo dejas.» (modo práctica) / «El tiempo sigue contando.» (modo examen) | Seguir con el simulacro · Salir |
| Abandonar simulacro | «¿Abandonar el simulacro?» | «Se cierra esta sesión y la próxima vez empezarás de cero.» | Cancelar · Abandonar |
| Grabar de nuevo | «¿Grabar de nuevo?» | «Se borrará la grabación anterior.» | Cancelar · Grabar de nuevo |
| Quitar la clave | «¿Quitar la clave de la API?» | «El feedback con IA dejará de funcionar hasta que añadas otra.» | Cancelar · Quitar |

(En las tablas, «·» separa botones; no es copy.)

---

## 10. Accesibilidad

### 10.1 Foco y estructura

- Anillo visible en todo lo interactivo: `outline: 2px solid var(--color-focus); outline-offset: 2px`; en el raíl, `--color-focus-on-shell`; en campos, borde de foco y anillo de 3 px. Nunca `outline: none` sin sustituto.
- Enlace «Saltar al contenido» como primer elemento. Landmarks `nav`, `header`, `main`. Un `h1` (o `h2` de página) por pantalla, jerarquía sin saltos.
- `lang="es"` en `<html>` y `lang="en"` en todo el contenido del examen.
- Diálogos con `<dialog>` nativo: foco inicial en la acción segura (o en «Seguir» en la subida de nivel), Esc cierra, el foco vuelve al disparador.

### 10.2 Teclado

| Ámbito | Teclas |
|---|---|
| Global | `Ctrl K` o `/`: búsqueda; `?`: atajos; `Esc`: cerrar |
| Reproductor | `1`–`4` o `A`–`D`: elegir; `Intro`: comprobar o siguiente; `←` `→`: pregunta anterior o siguiente; `F`: marcar |
| Part 6 | elegir hueco con `←` `→`, frase con `A`–`G` |
| Listening | `Espacio`: reproducir o pausar (práctica); `R`: desde el principio; `T`: transcripción (tras responder) |
| Speaking | `Espacio`: grabar o parar; `P`: escuchar la grabación |
| Tarjetas | `Espacio` o `Intro`: girar; `1`–`4`: calificar |
| Simulacro | `N`: navegador; `F`: marcar |
| Raíl | `↑` `↓` entre secciones (sin animación) |

Los atajos de una letra no actúan dentro de campos de texto.

### 10.3 Anuncios

| Qué | Cómo |
|---|---|
| Corrección | `aria-live="polite"` con «Correcto. Ganas 10 XP. {explicación}» o «Incorrecto. La respuesta correcta es D, make. {explicación}» |
| Toasts | región `aria-live="polite"`, `aria-relevant="additions"` |
| Temporizador | `role="timer"` sin anuncios por segundo; a 10, 5 y 1 min, `role="status"`: «Quedan 5 minutos» |
| Contador de palabras | anuncio al cruzar 140 y 190 |
| Subida de nivel | diálogo con `aria-labelledby` y `aria-describedby`; el confeti es `aria-hidden` |
| Cromos | `aria-label` completo: «Cromo 2, Part 1, The return of the handwritten letter, 7 de 8»; huecos: «Cromo 3, por conseguir» o el criterio de la insignia |
| Gráficos | `role="img"` con resumen en `aria-label` o `<desc>`, más «Ver como tabla» |
| Anillos y barras | `role="img"` o `role="progressbar"` con valores |
| Opciones | `role="radiogroup"` con `aria-labelledby`; tras responder, `aria-disabled="true"` |

### 10.4 Tamaños y color

- Objetivos de toque: 40 × 40 px mínimo en escritorio y 44 × 44 con puntero grueso (`@media (pointer: coarse)`). Chips del navegador: 34 px en escritorio, 44 en táctil.
- Texto mínimo funcional: 11 px (discos de cromo); interfaz, 13 px; lectura, 15 px; examen, 18 px.
- Contraste AA verificado en §3.6. Nada depende solo del color: formas de componente, iconos de estado, texto y altura distinta en la tira de respuestas.
- `forced-colors: active`: los cromos conservan borde y texto; las formas usan `CanvasText`; las láminas pasan a borde de 2 px.

### 10.5 Movimiento y tiempo

- Movimiento reducido completo (§6.6) y sin destellos (nada parpadea más de 3 veces por segundo; el barrido de lámina es una pasada).
- Los temporizadores del simulacro son inherentes al examen; por eso existe el modo práctica con pausa y la recarga vuelve en pausa sin penalización. Avisos a 10, 5 y 1 min.
- Las celebraciones nunca bloquean: todas se saltan y ninguna roba el foco salvo el diálogo de nivel.

---

## 11. Librerías recomendadas

Todas ya están en ARCHITECTURE.md §2.3; esta tabla dice para qué las usa el diseño.

| Paquete | Versión (ARCHITECTURE.md) | Uso en el diseño |
|---|---|---|
| `motion` (`motion/react`) | 14.9.1 | `AnimatePresence` (páginas, toasts, diálogos), `layoutId` (indicador del raíl), `animate()` (contadores, vuelo de XP, pegado de cromo), `useReducedMotion` junto a `html.rm` |
| `canvas-confetti` | 1.9.4 | **Se mantiene** (ARCHITECTURE.md §8.4 lo dejaba a criterio del diseño): «recortes del sobre» con `shapeFromPath`, colores de §6.5, `confetti.create()` para el lienzo dentro de diálogos, `disableForReducedMotion`. No hace falta un motor propio. |
| `@fontsource-variable/archivo` | 5.3.0 | `wdth.css` (peso + anchura) |
| `@fontsource-variable/literata` | 5.3.0 | `opsz.css` y `opsz-italic.css` |

No hacen falta librería de iconos (sprite propio), de gráficos (SVG a mano: columnas, líneas, calendario, escala), de toasts ni de paleta: los componentes de §7 se construyen con React, CSS Modules y elementos nativos (`<dialog>`, `<select>`).

La vista previa implementa su propio confeti y sus animaciones con JavaScript sin dependencias solo porque debe ser un único fichero; en la app se usan las librerías de esta tabla.

---

## 12. Lo que la arquitectura debe saber

| Necesidad de la UI | Detalle |
|---|---|
| Componente por parte | Cada tarea y pregunta trae su componente (Part 1 → Reading). La UI no lo deduce del tipo. |
| Variante de cromo | `component` para tareas, `paper` para mini-tests, `ink` para simulacros, lámina por `tier` para insignias, `gold-level` para niveles (corrige la tabla de §8.4). |
| Datos del cromo | `{ number, taskId, page, component, variant, state: 'empty'\|'earned', isNew, best: { score, maxScore } \| { scale }, earnedAt }`. `isNew` hasta que se ve una vez. |
| Tira del álbum en Inicio | Los 6 cromos más recientes y los números de cromo de las tareas del plan de hoy. |
| Insignias | `{ id, number (01–25), name, descriptionEs, icon, tier, xp, progress: { current, target } \| null, unlockedAt, isNew }`. |
| Nivel | `levelInfo` con `title` (para la banda del cromo dorado y el diálogo). |
| Recompensas | `Rewards` de §3.3 tal cual; el orden de la cola de celebraciones está en §6.7. Durante un simulacro, la cola se retiene hasta el informe. |
| Plan | Por ítem: `kind`, `titleEs`, `subtitleEs` (con el componente para pintar la forma), `estMinutes`, `xpEstimate`, `target`, `progress`. La fase del plan elige el titular de Inicio. |
| Preferencias | `theme`, `motion` y un booleano `confetti` (nuevo; por defecto `true`) en el perfil. |
| Gráficos | Historial diario con XP, acierto y minutos; recuentos por componente; serie de respuestas en primer intento con fecha y resultado (para la tira); notas de simulacro por intento. |
| Escenas de Speaking | El cliente mapea las `SceneKeyword` a pictogramas con las reglas de §5.5; si una tarea trae más de una clave por categoría, se usa la primera. |
| Vista previa | Sus valores de ejemplo siguen la curva de §6.5, el objetivo de 50 XP y la numeración de §6.14 (93 cromos). |

---

## 13. Lista de aceptación por pantalla

- [ ] Usa solo tokens; ningún color, radio ni duración literal.
- [ ] Español en Archivo; inglés del examen en Literata con `lang="en"`.
- [ ] Un titular que dice algo y una acción principal clara.
- [ ] Forma y nombre en todo lo que identifica un componente; texto en tinta.
- [ ] Estados de carga (esqueleto), vacío, error y, en controles, hover, foco, activo y desactivado.
- [ ] Foco visible y orden de tabulación lógico; atajos de §10.2 donde aplique.
- [ ] Anuncios `aria-live` de §10.3.
- [ ] Contraste AA (los pares nuevos, comprobados).
- [ ] Movimiento con los tokens de §6.2 y su versión reducida.
- [ ] Sin confeti fuera de §6.5 ni vuelos durante un simulacro.
- [ ] Probado a 360, 768, 1024 y 1440 px, en claro y oscuro.
- [ ] Copy según §9: minúscula inicial, sin emojis, sin flechas, plurales y formato `es-ES`.

---

## Apéndice A. Registro de la dirección

Proceso de la skill Impeccable para un mundo visual nuevo, adaptado a un agente sin acceso al usuario.

| Paso | Resultado |
|---|---|
| Contexto | Sin PRODUCT.md ni DESIGN.md previos. El brief limita la escritura a este fichero y a la vista previa, así que el contexto de producto se infirió del brief y del código; la tirada se ejecutó sobre una copia temporal fuera del repositorio. |
| Modo | Operate (superficie de trabajo). El brief fija «editorial y moderna», animaciones elaboradas y XP, niveles, insignias, confeti y celebraciones. |
| Rutina a evitar | El panel de e-learning (la v1) y su contrario previsible; la gamificación de dibujos animados. |
| Siete candidatos propios (por resonancia) | 1 Edición anotada (fosforito y boli de cuatro colores) · 2 El certificado y la escala Cambridge · 3 Colecciones por colores y lecturas graduadas · 4 Diccionario para estudiantes · 5 Taco de calendario · 6 Álbum de cromos · 7 Suplemento dominical |
| Tirada | Índice asignado: 6, **álbum de cromos**. Referencia `seed:4cae09956015f178`. |
| Retadores | Ikeda «datamatics», léxico decimonónico con láminas, notación Labanotation, carátula de casete, muro de streaming, catálogo Factory/Saville. Todos **descartados** frente al álbum en identificación del público y claridad del producto. |
| Mejoras tomadas de los descartados | Léxico: color en cuarentena (la página es tinta; el color se gana). Ikeda: el registro completo (tira con cada respuesta en Progreso). Labanotation: forma = componente y longitud = tiempo exacto. Casete: minutos alineados a la derecha y el plan que cabe en el objetivo. Streaming: el foco revela los datos sin mover nada. Factory: los números navegan (`#052`). |
| Traducción del encargo | El álbum aporta sistema (huecos, números, cromos, el gesto de pegar) y celebraciones; «editorial y moderna» fija los materiales: páginas blancas, tipografía grande y condensada, láminas solo donde se ganan. |
| Alternativa no construida | Edición anotada (la favorita del diseñador): subrayado fosforito y marcas de boli de cuatro colores como firma. Riesgo: es una estética frecuente en apps de estudio y tiende al «editorial» crema y serif. Disponible si el usuario la prefiere. |
| Pendiente | Crear `PRODUCT.md` con el usuario (`/impeccable init`) y, si se quiere, `.impeccable/design.json`; no se hizo por el límite de ficheros del encargo. |

## Apéndice B. Qué demuestra la vista previa

| Sección | Qué probar |
|---|---|
| Inicio | raíl con indicador que se desplaza (clic), barra superior, titular, objetivo y racha, plan con minutos, tira del álbum, cinco anillos, actividad con tooltip, dónde reforzar; raíl compacto y barra inferior al estrechar |
| Práctica, Part 1 | texto continuo con 8 huecos, navegador, opciones con teclado, brillo y XP volando al acertar, sacudida y corrección en el texto al fallar, resultados con el cromo que se pega |
| Subida de nivel | coreografía completa, saltable, confeti sobre el diálogo, versión reducida |
| Tokens | color en los dos temas, tipografía, espaciado, radios, sombras y curvas reproducibles |
| Componentes | botones, campos (clave de la API enmascarada), opciones, huecos, Part 3 y Part 4, navegador, temporizador, etiquetas, progreso, cromos e insignias (con desbloqueo), tarjeta que gira, toasts, banners, vacío, carga, servidor caído, paleta, escala Cambridge, contador y rúbrica de Writing |

Comprobada con Chrome sin interfaz a 1440 × 900 y 390 × 844, en claro, oscuro y movimiento reducido, sin errores de consola. El detector de Impeccable no encuentra fallos de contraste; lo que queda (cara del cromo a sangre, brillo de esqueleto, pozos de la hoja de especificación) es intencionado.
