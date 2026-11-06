// Route registration. Each module owns one area of the REST contract (ARCHITECTURE §7).

/** @param {import('fastify').FastifyInstance} app @param {object} services */
export function registerRoutes(app, services) {
  app.get('/api/health', async () => services.health.health());
}
