# Prompt para Claude (diseño de la app)

Copia y pega todo el bloque de abajo:

---

Quiero que diseñes y construyas una web app de una sola página (React + Tailwind, autocontenida en un único archivo) para prepararme el examen **Cambridge B2 First (FCE)**, con fecha objetivo el **19 de septiembre de 2026**.

**Prioridad absoluta: simplicidad, velocidad y buena experiencia de usuario.** Nada de dependencias pesadas ni animaciones innecesarias. Debe cargar rápido y sentirse ligera.

**Estilo visual de referencia** (adjunto captura): un dashboard tipo e-learning con sidebar de navegación a la izquierda, buscador y perfil arriba, tarjetas redondeadas con sombra suave, paleta de colores alegre (turquesa/teal como color principal, con acentos en coral/rosa y amarillo), tipografía sans-serif limpia, ilustraciones planas tipo "flat design", mucho espacio en blanco y badges/stats numéricos destacados en tarjetas de color sólido. Quiero ese mismo lenguaje visual pero adaptado a una app de estudio de inglés (nada de temática de curso genérico).

**Navegación (sidebar)** con estas 5 secciones:
1. **Dashboard** — resumen de progreso por destreza, racha de estudio, cuenta atrás hasta el 19/9, y "qué toca hoy".
2. **Teoría** — fichas de contenido por cada parte del examen (Reading & Use of English, Writing, Listening, Speaking) más un bloque de gramática y vocabulario B2.
3. **Práctica** — ejercicios sueltos por tipo de tarea (cloze, transformations, word formation, etc.) con corrección y explicación inmediata.
4. **Simulacros** — exámenes completos cronometrados que replican el formato real (con temporizador visible).
5. **Progreso** — estadísticas de precisión por sección para detectar puntos débiles.

**Elementos de UI que necesito:**
- Barra/círculo de progreso por destreza en el Dashboard.
- Contador regresivo hasta la fecha del examen.
- Componente de pregunta tipo test (multiple choice) con feedback instantáneo (correcto/incorrecto + explicación).
- Componente de "rellenar huecos" (cloze/gap-fill).
- Área de texto con contador de palabras para las tareas de Writing (140-190 palabras).
- Temporizador para los simulacros (cuenta atrás por sección, ej. 75 min para Reading & Use of English).
- Gráfico simple de progreso a lo largo del tiempo (tipo el "Monthly Progress" de la referencia).
- Persistencia de datos entre sesiones (que no se pierda el progreso al cerrar).

**Contenido:** de momento solo necesito la estructura navegable y componentes funcionales con datos de ejemplo/placeholder; el contenido real (teoría, bancos de preguntas, simulacros) lo iremos rellenando después.

**Tono visual/copy:** motivador y cercano, en español para las instrucciones de la interfaz, pero el contenido de estudio (ejercicios, teoría) en inglés, como corresponde a un examen de Cambridge.

---
