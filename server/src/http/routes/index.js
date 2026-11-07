// Route registration. Each module owns one area of the REST contract (ARCHITECTURE §7).
import { aiRoutes } from './ai.js';
import { contentRoutes } from './content.js';
import { practiceRoutes } from './practice.js';
import { productionRoutes } from './production.js';
import { progressRoutes } from './progress.js';

/** @param {import('fastify').FastifyInstance} app @param {object} services */
export function registerRoutes(app, services) {
  contentRoutes(app, services);
  practiceRoutes(app, services);
  progressRoutes(app, services);
  productionRoutes(app, services);
  aiRoutes(app, services);
}
