import type { FastifyInstance } from "fastify";

export async function registerStaffAuthRoutes(app: FastifyInstance) {
  // NOTE: This module is intentionally NOT wired in main.ts yet.

  // POST /staff/auth/login
  app.post("/staff/auth/login", async (request, reply) => {
    // TODO: validate body via Zod: { phone, password } (or pin)
    // TODO: verify staff exists + status=active + venue scope
    // TODO: issue JWT for actorType="staff" with staffId, venueId, tenantId
    return reply.code(501).send({ message: "Not implemented" });
  });

  // POST /staff/auth/logout (optional)
  app.post("/staff/auth/logout", async (request, reply) => {
    // TODO: invalidate token if you use allowlist/denylist; otherwise no-op
    return reply.code(501).send({ message: "Not implemented" });
  });

  // GET /staff/me
  app.get("/staff/me", async (request, reply) => {
    // TODO: staff auth required
    // TODO: return current staff profile (no salary unless needed)
    return reply.code(501).send({ message: "Not implemented" });
  });
}
