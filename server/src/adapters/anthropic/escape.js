// Escaping of everything that goes between the tags of a prompt. The text of an exercise, a student answer and a draft
// written by Claude earlier are all data: none of them may close a tag and start speaking as the prompt.

/** Plain text: `<` and `>` become entities, so no tag can be opened or closed from inside a value. */
export const escapeTag = (value) => String(value).replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** JSON text: `<` and `>` become \u003c and \u003e, which keeps the JSON valid and readable by the model. */
export const escapeJson = (value, space) => JSON.stringify(value, null, space).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
