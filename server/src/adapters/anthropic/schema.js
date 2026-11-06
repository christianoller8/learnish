// JSON Schema of the structured feedback (ARCHITECTURE §6.11). Structured outputs do not support
// minimum/maximum, so scores use an enum; every object is closed and lists all its fields as required.

const criterion = {
  type: 'object',
  additionalProperties: false,
  required: ['score', 'justificationEs'],
  properties: { score: { type: 'integer', enum: [0, 1, 2, 3, 4, 5] }, justificationEs: { type: 'string' } },
};

export const FEEDBACK_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['scores', 'overallEs', 'strengthsEs', 'improvementsEs', 'corrections', 'upgrades', 'taskCompletionEs', 'estimatedLevel'],
  properties: {
    scores: {
      type: 'object',
      additionalProperties: false,
      required: ['content', 'communicativeAchievement', 'organisation', 'language'],
      properties: {
        content: { $ref: '#/$defs/criterion' },
        communicativeAchievement: { $ref: '#/$defs/criterion' },
        organisation: { $ref: '#/$defs/criterion' },
        language: { $ref: '#/$defs/criterion' },
      },
    },
    overallEs: { type: 'string' },
    strengthsEs: { type: 'array', items: { type: 'string' } },
    improvementsEs: { type: 'array', items: { type: 'string' } },
    corrections: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['original', 'corrected', 'explanationEs', 'category'],
        properties: {
          original: { type: 'string' },
          corrected: { type: 'string' },
          explanationEs: { type: 'string' },
          category: { type: 'string', enum: ['grammar', 'vocabulary', 'spelling', 'punctuation', 'register', 'cohesion'] },
        },
      },
    },
    upgrades: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['original', 'suggestion', 'whyEs'],
        properties: { original: { type: 'string' }, suggestion: { type: 'string' }, whyEs: { type: 'string' } },
      },
    },
    taskCompletionEs: { type: 'string' },
    estimatedLevel: { type: 'string', enum: ['below-B2', 'B2', 'C1'] },
  },
  $defs: { criterion },
};
