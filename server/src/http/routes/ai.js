// Routes of the AI study features (MEJORAS §2.6): explanations, generated exercises and Speaking feedback.
// SRV-AI registers them here. Every route with effects goes through the global X-Learnish-Client and
// Host/Origin hooks, and declares a JSON Schema with `additionalProperties: false` (see `object()` in ../schemas.js).

/** @param {import('fastify').FastifyInstance} app @param {object} services */
// eslint-disable-next-line no-unused-vars -- the signature is the contract SRV-AI implements
export function aiRoutes(app, services) {}
