import type { FastifyInstance } from "fastify";
import { z } from "zod";

const loginBodySchema = z.object({
  phone: z.string().min(7).max(20),
  password: z.string().min(4).max(64),
});

function badRequest(reply: any, issues: any) {
  return reply.code(400).send({ message: "Validation error", issues });
}

export async function registerStaffAuthRoutes(app: FastifyInstance) {
  // NOTE: This module is intentionally NOT wired in main.ts yet.

  // POST /staff/auth/login
  app.post("/staff/auth/login", async (request, reply) => {
    const parsed = loginBodySchema.safeParse(request.body);
    if (!parsed.success) return badRequest(reply, parsed.error.issues);

    // TODO: verify staff exists + status=active + venue scope
    // TODO: compare password hash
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
    const authHeader = request.headers.authorization;
    if (typeof authHeader !== "string" || authHeader.trim().length === 0) {
      return reply.code(401).send({ message: "Unauthorized" });
    }

    // TODO: staff auth required (verify JWT)
    // TODO: return current staff profile
    return reply.code(501).send({ message: "Not implemented" });
  });
}
