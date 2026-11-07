// Fixed drafts the simulated Claude (`LEARNISH_AI_FAKE=1`) returns for R18. Each one has the shape of
// `toGenerationSchema(type)` and passes the content validator once the server completes it. They are
// deliberately short: texts under the word range of the real exam only produce validator warnings.

const q = (n, rest) => ({ n, ...rest });
const choice = (n, options, answer, explanationEs) => q(n, { options, answer, explanationEs });
const text = (n, answers, explanationEs) => q(n, { answers, explanationEs });

const DRAFTS = {
  'rue.p1': {
    title: 'Finding a balance',
    tags: ['collocations', 'phrasal-verbs', 'health'],
    text: [
      'Many people find it hard to {{1}} a healthy balance between work and free time. In my case, the problem began when I {{2}} a new job in the city centre. The hours were long, and I often {{3}} at the office long before sunrise.',
      'After a few months I was so tired that I could hardly {{4}} my eyes open during meetings. A colleague {{5}} me to take up some sport, so I joined a swimming club near my flat. At first it was a real {{6}} to get out of bed early, but I soon began to feel much more {{7}} during the day. Looking back, I am glad I {{8}} her advice, because swimming has changed the way I feel about my whole week.',
    ],
    questions: [
      choice(1, ['make', 'strike', 'take', 'give'], 1, "'Strike a balance' es la colocación fija. 'Make a balance' no existe en inglés."),
      choice(2, ['took up', 'got on', 'put up', 'set off'], 0, "'Take up a job' significa empezar un trabajo nuevo; los otros phrasal verbs no encajan con 'job'."),
      choice(3, ['arrived', 'reached', 'came', 'got'], 0, "'Arrive at' lleva la preposición 'at'; 'reach' no la admite y 'came' o 'got' no la piden así."),
      choice(4, ['hold', 'keep', 'stay', 'remain'], 1, "'Keep your eyes open' es la expresión natural; 'hold' no se usa con 'eyes open' en este sentido."),
      choice(5, ['suggested', 'advised', 'insisted', 'proposed'], 1, "'Advise somebody to do something' es la estructura correcta; 'suggest' o 'propose' no admiten 'me to'."),
      choice(6, ['effort', 'work', 'task', 'labour'], 0, "'A real effort' es la colocación; 'work' es incontable y no admite 'a real'."),
      choice(7, ['alert', 'alarm', 'alarmed', 'aware'], 0, "'Alert' significa despierto y atento; 'aware' habla de ser consciente de algo."),
      choice(8, ['followed', 'obeyed', 'kept', 'went'], 0, "'Follow advice' es la colocación habitual; 'obey' se usa con órdenes y reglas."),
    ],
  },
  'rue.p2': {
    title: 'A week in the kitchen',
    tags: ['prepositions', 'linkers', 'cooking'],
    text: [
      'Last summer I decided to {{1}} part in a local cooking course, mainly because I wanted to learn how to make something other than pasta. I felt nervous at first, but there was {{2}} reason to worry, because everybody else was a beginner too.',
      'I had never cooked {{3}} anyone outside my family, and the teacher, a cheerful woman called Marta, explained that good food depends {{4}} fresh ingredients rather than expensive equipment. By the end of the week, each {{5}} us had made a full three-course meal, and we invited our friends to try it.',
      'Not everything went well; the soup, {{6}} instance, was far too salty, but nobody seemed to mind. {{7}} then, I have cooked dinner for my flatmates several times, and they say I am getting better. If you are looking for a hobby {{8}} will teach you something useful, I would definitely recommend a course like this one.',
    ],
    questions: [
      text(1, ['take'], "'Take part in' es la expresión fija para participar en una actividad."),
      text(2, ['no'], "'There was no reason to worry' es la estructura natural: 'no' niega el sustantivo 'reason'."),
      text(3, ['for'], "'Cook for somebody' pide la preposición 'for' delante de la persona que recibe la comida."),
      text(4, ['on'], "El verbo 'depend' se construye con la preposición 'on'."),
      text(5, ['of'], "'Each of us' combina 'each' con 'of' y un pronombre en plural."),
      text(6, ['for'], "'For instance' es una expresión fija que introduce un ejemplo."),
      text(7, ['since'], "'Since then' indica desde aquel momento hasta ahora y va con el present perfect."),
      text(8, ['that', 'which'], "Pronombre relativo de cosa que hace de sujeto: 'that' o 'which'."),
    ],
  },
  'rue.p3': {
    title: 'Choosing a career',
    tags: ['word-formation', 'work'],
    text: [
      'Choosing a career can be a {{1}} experience for a young person. Many students feel under {{2}} from their families to study subjects that lead to a safe and well-paid job. However, {{3}} of this kind can sometimes lead to unhappiness later in life.',
      'A growing number of graduates are now {{4}} their parents by starting small businesses instead. These young {{5}} often work long hours at first, but they say the {{6}} of being their own boss is worth it. Experts argue that employers should offer more flexible conditions so that {{7}} workers do not leave for other countries. In the end, a {{8}} choice is one that makes a person feel proud of their work.',
    ],
    questions: [
      q(1, { stem: 'FRIGHTEN', answers: ['frightening'], explanationEs: "Después de 'a' y antes de 'experience' hace falta un adjetivo: FRIGHTEN + -ing = 'frightening'." }),
      q(2, { stem: 'PRESS', answers: ['pressure'], explanationEs: "Tras 'under' hace falta un sustantivo: PRESS se convierte en 'pressure' con un cambio interno." }),
      q(3, { stem: 'ADVISE', answers: ['advice'], explanationEs: "El sujeto de la frase es un sustantivo incontable: ADVISE pasa a 'advice'." }),
      q(4, { stem: 'OBEY', answers: ['disobeying'], explanationEs: "El sentido es contrario ('en vez de obedecer'): prefijo dis- y terminación -ing después de 'are now'." }),
      q(5, { stem: 'ARTIST', answers: ['artists'], explanationEs: "Después del adjetivo 'young' y antes de 'often work' hace falta un sustantivo en plural: 'artists'." }),
      q(6, { stem: 'FREE', answers: ['freedom'], explanationEs: "Después de 'the' hace falta un sustantivo abstracto: FREE + -dom = 'freedom'." }),
      q(7, { stem: 'TALENT', answers: ['talented'], explanationEs: "Delante del sustantivo 'workers' va un adjetivo: TALENT + -ed = 'talented'." }),
      q(8, { stem: 'SUCCESS', answers: ['successful'], explanationEs: "Delante de 'choice' hace falta un adjetivo: SUCCESS + -ful = 'successful'." }),
    ],
  },
  'rue.p4': {
    title: 'Same meaning, new words',
    tags: ['modals-deduction', 'wishes', 'passive'],
    questions: [
      q(1, { sentence: "I haven't seen my cousin for six years.", keyword: 'SAW', before: 'The last time', after: 'was six years ago.', answers: ['I saw my cousin'], chunks: [['I saw'], ['my cousin']], explanationEs: "Present perfect con 'for' se transforma en 'The last time + pasado simple ... was ... ago'." }),
      q(2, { sentence: 'She started learning Italian three years ago.', keyword: 'BEEN', before: 'She has', after: 'Italian for three years.', answers: ['been learning'], chunks: [['been'], ['learning']], explanationEs: "'Started ... ago' pasa a present perfect continuous con 'for': 'has been learning ... for three years'." }),
      q(3, { sentence: "It isn't necessary for you to bring a gift.", keyword: 'NEED', before: 'You', after: 'a gift.', answers: ["don't need to bring", "needn't bring"], chunks: [['need to', 'need not'], ['bring']], explanationEs: "'It isn't necessary for you to' equivale a 'You don't need to'." }),
      q(4, { sentence: 'Tom regrets not studying harder at school.', keyword: 'WISHES', before: 'Tom', after: 'harder at school.', answers: ['wishes he had studied'], chunks: [['wishes he'], ['had studied']], explanationEs: "'Regret + -ing' sobre el pasado se expresa con 'wish + past perfect'." }),
      q(5, { sentence: 'They cancelled the meeting because of the storm.', keyword: 'CALLED', before: 'The meeting', after: 'because of the storm.', answers: ['was called off'], chunks: [['was called'], ['off']], explanationEs: "Voz pasiva con el phrasal verb 'call off' (cancelar): 'was called off'." }),
      q(6, { sentence: "I'd rather stay at home than go out tonight.", keyword: 'PREFER', before: 'I would', after: 'than go out tonight.', answers: ['prefer to stay at home'], chunks: [['prefer to'], ['stay at home']], explanationEs: "'I'd rather + infinitivo' equivale a 'I would prefer to + infinitivo'." }),
    ],
  },
  'rue.p5': {
    title: 'Bees on the roof',
    tags: ['nature', 'city-life'],
    textType: 'article',
    text: [
      'When Clara Jensen first put a beehive on the roof of her apartment block, her neighbours were less than delighted. They imagined swarms of angry insects drifting through open windows. Two years later, the same neighbours queue at her door every autumn to buy a jar of honey.',
      "Clara had never planned to become a beekeeper. She took the course on a whim, after a friend cancelled a trip and left her with a free weekend and a non-refundable ticket. 'I expected to be bored,' she says, 'but I came home completely fascinated.' Within a month she had bought her first colony.",
      "City bees, it turns out, often do better than their country cousins. Gardens, parks and balcony planters provide a wide variety of flowers from early spring to late autumn, while farmland can offer little beyond a single crop. Clara's bees also avoid the pesticides that are widely used on fields.",
      'Not everything is easy, however. Winters on a rooftop are windy, and the hive has to be protected carefully. Clara spends most of the cold months worrying, and she admits that she checks the weather forecast far more often than she used to.',
      "Her advice to anyone thinking of starting is simple: begin with one hive, find a patient teacher and expect to make mistakes. 'The bees will forgive you,' she laughs, 'as long as you are calm.'",
    ],
    questions: [
      q(1, { stem: "What does the writer say about Clara's neighbours at the start?", options: ['They complained to the owner of the building.', 'They were worried about insects entering their homes.', 'They refused to speak to Clara for two years.', 'They wanted to keep bees themselves.'], answer: 1, evidence: 'They imagined swarms of angry insects drifting through open windows.', explanationEs: 'El texto dice que los vecinos imaginaban enjambres entrando por las ventanas. No se habla de quejas formales ni de querer tener abejas.' }),
      q(2, { stem: 'Why did Clara take the beekeeping course?', options: ['A friend had recommended it to her.', 'She wanted to change her career.', 'She happened to have a free weekend.', 'She hoped to sell honey.'], answer: 2, evidence: 'after a friend cancelled a trip and left her with a free weekend and a non-refundable ticket', explanationEs: 'Hizo el curso por casualidad, porque una amiga canceló un viaje y le quedó el fin de semana libre; nadie se lo recomendó.' }),
      q(3, { stem: 'How did Clara feel when she came home from the course?', options: ['Surprisingly interested', 'Quite disappointed', 'Extremely tired', 'Rather nervous'], answer: 0, evidence: 'but I came home completely fascinated.', explanationEs: "Esperaba aburrirse, pero volvió 'completamente fascinada': le interesó más de lo que esperaba." }),
      q(4, { stem: 'According to the article, why do bees often do well in cities?', options: ['There are fewer insects that attack them.', 'Flowers are available for most of the year.', 'Cities are warmer than the countryside.', 'People look after them carefully.'], answer: 1, evidence: 'provide a wide variety of flowers from early spring to late autumn', explanationEs: 'Los jardines y parques ofrecen flores desde la primavera hasta el otoño; el campo suele tener un solo cultivo.' }),
      q(5, { stem: 'What is the writer\'s attitude towards winters on the roof?', options: ['They are the best time of year for the bees.', 'They cause Clara a great deal of concern.', 'They are too cold for any beekeeping.', 'They never cause any real problems.'], answer: 1, evidence: 'Clara spends most of the cold months worrying', explanationEs: 'Clara pasa la mayor parte de los meses fríos preocupada por la colmena, así que los inviernos le causan inquietud.' }),
      q(6, { stem: 'What does Clara suggest to people who want to start?', options: ['Buy several hives at once.', 'Avoid making any mistakes.', 'Accept that mistakes will happen.', 'Learn everything from books first.'], answer: 2, evidence: 'expect to make mistakes', explanationEs: "Su consejo es empezar con una colmena y 'esperar cometer errores': hay que aceptar que se equivocará." }),
    ],
  },
};

/** A copy of the fixed draft for a task type (the shape Claude writes, before the server completes it). */
export function sampleDraft(type) {
  const draft = DRAFTS[type];
  if (!draft) throw new Error(`No sample draft for "${type}"`);
  return structuredClone(draft);
}

export const SAMPLE_DRAFT_TYPES = Object.freeze(Object.keys(DRAFTS));
