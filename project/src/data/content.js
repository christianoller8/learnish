
export const SECTIONS = {
  DASHBOARD: 'dashboard',
  TEORIA: 'teoria',
  PRACTICA: 'practica',
  SIMULACROS: 'simulacros',
  PROGRESO: 'progreso',
  PRUEBAS: 'pruebas',
};

// Sidebar order and labels.
export const SECTION_NAV = [
  { id: SECTIONS.DASHBOARD, label: 'Dashboard' },
  { id: SECTIONS.TEORIA, label: 'Teoría' },
  { id: SECTIONS.PRACTICA, label: 'Práctica' },
  { id: SECTIONS.SIMULACROS, label: 'Simulacros' },
  { id: SECTIONS.PROGRESO, label: 'Progreso' },
  { id: SECTIONS.PRUEBAS, label: 'Pruebas' },
];

export const TEAL = '#1F9C90';
export const CORAL = '#FF7A7A';
export const YELLOW = '#FFC542';
export const BLUE = '#5B8DEF';

export const SKILL_META = {
  reading: { label: 'Reading & Use of English', color: TEAL },
  writing: { label: 'Writing', color: CORAL },
  listening: { label: 'Listening', color: YELLOW },
  speaking: { label: 'Speaking', color: BLUE },
};

export const THEORY_TOPICS = [
  { id: 'reading', title: 'Reading & Use of English', color: TEAL, chipBg: '#E3F6F3',
    summary: '7 partes, 75 minutos: opción múltiple, cloze, transformaciones y comprensión de textos.',
    bullets: [
      'Parte 1: Multiple Choice Cloze — elige la opción correcta (léxico) para 8 huecos.',
      'Parte 2: Open Cloze — completa huecos sin opciones (gramática funcional).',
      'Parte 3: Word Formation — transforma una palabra raíz en la forma correcta.',
      'Parte 4: Key Word Transformations — reescribe la frase usando una palabra clave.',
      'Partes 5-7: comprensión lectora con opción múltiple, encaje de frases y localización de información.',
    ]},
  { id: 'writing', title: 'Writing', color: CORAL, chipBg: '#FFE9E9',
    summary: '2 partes, 80 minutos. Cada respuesta debe tener entre 140 y 190 palabras.',
    bullets: [
      'Parte 1 (obligatoria): essay argumentativo a partir de una pregunta y dos ideas dadas.',
      'Parte 2 (a elegir 1 de 3): carta/email, reseña, informe o relato corto.',
      'Cuida la estructura en párrafos, los conectores y el registro (formal/informal).',
      'Revisa siempre ortografía y concordancia antes de terminar.',
    ]},
  { id: 'listening', title: 'Listening', color: YELLOW, chipBg: '#FFF6DC',
    summary: '4 partes, unos 40 minutos incluyendo el tiempo para pasar respuestas.',
    bullets: [
      'Cada audio se escucha dos veces.',
      'Parte 1: 8 extractos cortos no relacionados, opción múltiple.',
      'Parte 2: sentence completion — huecos con información concreta.',
      'Parte 3: multiple matching entre 5 hablantes y 8 opciones.',
      'Parte 4: entrevista o debate largo, opción múltiple.',
    ]},
  { id: 'speaking', title: 'Speaking', color: BLUE, chipBg: '#EAF0FF',
    summary: '4 partes, unos 14 minutos, con otro candidato y dos examinadores.',
    bullets: [
      'Parte 1: entrevista breve sobre ti mismo.',
      'Parte 2: "long turn" — hablas 1 minuto comparando dos fotos.',
      'Parte 3: tarea colaborativa con tu compañero (discusión guiada).',
      'Parte 4: conversación más amplia sobre el tema de la Parte 3.',
    ]},
  { id: 'grammar', title: 'Gramática B2', color: '#16826F', chipBg: '#E3F6F3',
    summary: 'Los puntos que más se repiten en Use of English y Speaking/Writing.',
    bullets: [
      'Condicionales (0, 1, 2, 3 y mixtos) y estructuras con "wish/if only".',
      'Voz pasiva, incluyendo formas con verbos modales.',
      'Estilo indirecto (reported speech) con cambios de tiempo verbal.',
      'Oraciones de relativo, defining y non-defining.',
      "Verbos modales de deducción (must/might/can't have + participio).",
      'Gerundio vs. infinitivo tras ciertos verbos.',
    ]},
  { id: 'vocabulary', title: 'Vocabulario B2', color: '#C15353', chipBg: '#FFE9E9',
    summary: 'Colocaciones, phrasal verbs y formación de palabras — clave en Parte 3 y 4.',
    bullets: [
      'Phrasal verbs frecuentes (give up, come across, put off...).',
      'Collocations con make/do/take/get.',
      'Prefijos y sufijos para formación de palabras (un-, -ness, -tion, -able).',
      'Linkers de contraste, causa y consecuencia (although, due to, therefore).',
      'Expresiones idiomáticas comunes en el examen.',
    ]},
];

export const EXERCISE_TYPES = [
  { id: 'use_of_english_mcq', kind: 'mcq', title: 'Multiple Choice Cloze', skillKey: 'reading', color: TEAL, count: 5,
    desc: 'Elige la opción correcta para completar el texto.' },
  { id: 'open_cloze', kind: 'typed', mode: 'inline', title: 'Open Cloze', skillKey: 'reading', color: YELLOW, count: 5,
    desc: 'Completa los huecos sin opciones dadas.' },
  { id: 'word_formation', kind: 'typed', mode: 'inline', title: 'Word Formation', skillKey: 'reading', color: CORAL, count: 5,
    desc: 'Forma la palabra correcta a partir de la palabra raíz.' },
  { id: 'key_word_transformation', kind: 'typed', mode: 'full', title: 'Key Word Transformations', skillKey: 'reading', color: BLUE, count: 5,
    desc: 'Reescribe la frase usando la palabra dada, sin cambiar el significado.' },
  { id: 'writing_task', kind: 'writing', title: 'Writing Practice', skillKey: 'writing', color: CORAL, count: 1,
    desc: 'Practica una redacción con contador de palabras en vivo.' },
];

export const MCQ_QUESTIONS = [
  { id: 1, text: "I couldn't help ___ when he told that joke.", options: ['laughing', 'to laugh', 'laugh', 'laughed'], correct: 0, explanation: '"Can\'t help" se construye con gerundio: can\'t help + -ing.' },
  { id: 2, text: 'By the time she called, I ___ already left.', options: ['have', 'had', 'was', 'has'], correct: 1, explanation: 'Pasado perfecto (had + participio) para una acción anterior a otra pasada.' },
  { id: 3, text: "If I ___ you, I'd apologise.", options: ['am', 'was', 'were', 'be'], correct: 2, explanation: 'Segundo condicional: "if I were you" es la forma fija, aunque el sujeto sea "I".' },
  { id: 4, text: 'This is the hotel ___ we stayed last summer.', options: ['which', 'where', 'who', 'whose'], correct: 1, explanation: '"Where" introduce una cláusula relativa de lugar.' },
  { id: 5, text: "She's used to ___ up early.", options: ['get', 'getting', 'got', 'gets'], correct: 1, explanation: '"Be used to" va seguido de gerundio, no de infinitivo.' },
];

export const OPEN_CLOZE_ITEMS = [
  { id: 1, before: "I've lived in Madrid ", hint: null, after: ' 2019.', answers: ['since'] },
  { id: 2, before: 'She apologised ', hint: null, after: ' being late for the meeting.', answers: ['for'] },
  { id: 3, before: 'No sooner had he sat down ', hint: null, after: ' the phone rang.', answers: ['than'] },
  { id: 4, before: "I'd rather you didn't tell ", hint: null, after: ' about this.', answers: ['anyone', 'anybody'] },
  { id: 5, before: 'The more you practise, the ', hint: null, after: " you'll become.", answers: ['better'] },
];

export const WORD_FORMATION_ITEMS = [
  { id: 1, before: 'The exam requires a lot of ', hint: 'PATIENT', after: ' and hard work.', answers: ['patience'] },
  { id: 2, before: 'Her presentation was extremely ', hint: 'IMPRESS', after: '.', answers: ['impressive'] },
  { id: 3, before: 'He made a ', hint: 'DECIDE', after: ' to leave the company.', answers: ['decision'] },
  { id: 4, before: 'The results were completely ', hint: 'EXPECT', after: '.', answers: ['unexpected'] },
  { id: 5, before: 'Please read the instructions ', hint: 'CARE', after: ' before starting.', answers: ['carefully'] },
];

export const KEY_WORD_ITEMS = [
  { id: 1, before: "It's not necessary for you to finish the report today.", hint: 'NEED', after: '', answers: ["you don't need to finish the report today", 'you need not finish the report today', "you needn't finish the report today"] },
  { id: 2, before: "I haven't seen my cousin for six years.", hint: 'SAW', after: '', answers: ['the last time i saw my cousin was six years ago', "it's six years since i last saw my cousin", 'it is six years since i last saw my cousin'] },
  { id: 3, before: '"Don\'t touch my computer," she said to her brother.', hint: 'TOLD', after: '', answers: ['she told her brother not to touch her computer'] },
  { id: 4, before: 'He was too tired to keep working.', hint: 'SO', after: '', answers: ["he was so tired that he couldn't keep working", 'he was so tired that he could not keep working'] },
  { id: 5, before: 'They cancelled the match because of the storm.', hint: 'DUE', after: '', answers: ['the match was cancelled due to the storm', 'due to the storm the match was cancelled'] },
];

export const WRITING_MIN = 140;
export const WRITING_MAX = 190;
export const countWords = (text) => (text.trim().match(/\S+/g) || []).length;

export function getTypedItems(typeId) {
  if (typeId === 'open_cloze') return OPEN_CLOZE_ITEMS;
  if (typeId === 'word_formation') return WORD_FORMATION_ITEMS;
  if (typeId === 'key_word_transformation') return KEY_WORD_ITEMS;
  return [];
}

export const WRITING_PROMPT = 'You have received an email from your English-speaking friend Sam. Write an essay for your English teacher, giving your opinion on the following question: "Is it better to travel alone or with other people?" Write 140-190 words.';

export const EXAMS = [
  { id: 'exam1', title: 'Simulacro Completo #1', sections: [
    { id: 'reading', name: 'Reading & Use of English', minutes: 75 },
    { id: 'writing', name: 'Writing', minutes: 80 },
    { id: 'listening', name: 'Listening', minutes: 40 },
    { id: 'speaking', name: 'Speaking', minutes: 14 },
  ]},
  { id: 'exam2', title: 'Simulacro Completo #2', sections: [
    { id: 'reading', name: 'Reading & Use of English', minutes: 75 },
    { id: 'writing', name: 'Writing', minutes: 80 },
    { id: 'listening', name: 'Listening', minutes: 40 },
    { id: 'speaking', name: 'Speaking', minutes: 14 },
  ]},
];
