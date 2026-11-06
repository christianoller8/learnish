// Reusable JSON Schema pieces for the routes (ARCHITECTURE §7.1, §11 row 9).

export const contentId = { type: 'string', pattern: '^[a-z0-9]+(-[a-z0-9]+)*$', maxLength: 48 };
export const questionId = { type: 'string', pattern: '^[a-z0-9]+(-[a-z0-9]+)*\\.[0-9]{1,3}$', maxLength: 56 };
export const intId = { type: 'integer', minimum: 1, maximum: 2_000_000_000 };
export const paperName = { enum: ['rue', 'writing', 'listening', 'speaking'] };
export const day = { type: 'string', pattern: '^[0-9]{4}-[0-9]{2}-[0-9]{2}$', maxLength: 10 };

export const response = {
  type: 'object',
  properties: { choice: { type: 'integer', minimum: -1, maximum: 50 }, text: { type: 'string', maxLength: 2000 } },
  additionalProperties: false,
  minProperties: 1,
};

export const answerItem = {
  type: 'object',
  properties: { questionId, response },
  required: ['questionId', 'response'],
  additionalProperties: false,
};

const score = { type: 'integer', minimum: 0, maximum: 5 };
export const writingScores = {
  type: 'object',
  properties: { content: score, communicativeAchievement: score, organisation: score, language: score },
  required: ['content', 'communicativeAchievement', 'organisation', 'language'],
  additionalProperties: false,
};
export const speakingScores = {
  type: 'object',
  properties: { grammarVocabulary: score, discourseManagement: score, pronunciation: score, interactiveCommunication: score, globalAchievement: score },
  required: ['grammarVocabulary', 'discourseManagement', 'pronunciation', 'interactiveCommunication', 'globalAchievement'],
  additionalProperties: false,
};

/** Schema of an object with the given properties; unknown properties are errors. */
export const object = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });

export const params = (properties) => object(properties, Object.keys(properties));
export const query = (properties, required = []) => object(properties, required);
