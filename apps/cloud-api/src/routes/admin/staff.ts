import type { FastifyInstance } from "fastify";

export async function registerAdminStaffRoutes(app: FastifyInstance) {
  // NOTE: This module is intentionally NOT wired in main.ts yet.

  // GET /admin/staff?status=active|inactive&role=...
  app.get("/admin/staff", async (request, reply) => {
    // TODO: auth/permission (admin/manager)
    // TODO: validate query via Zod: { status?, role?, page?, limit? }
    // TODO: service.listStaff(...)
    return reply.code(501).send({ message: "Not implemented" });
  });

  // POST /admin/staff
  app.post("/admin/staff", async (request, reply) => {
    // TODO: auth/permission (admin)
    // TODO: validate body via Zod
    // TODO: service.createStaff(...)
    return reply.code(501).send({ message: "Not implemented" });
  });

  // GET /admin/staff/:id
  app.get("/admin/staff/:id", async (request, reply) => {
    // TODO: auth/permission (admin/manager)
    // TODO: validate params via Zod: { id }
    // TODO: service.getStaffById(...)
    return reply.code(501).send({ message: "Not implemented" });
  });

  // PUT /admin/staff/:id
  app.put("/admin/staff/:id", async (request, reply) => {
    // TODO: auth/permission (admin)
    // TODO: validate params+body via Zod
    // TODO: service.updateStaff(...)
    return reply.code(501).send({ message: "Not implemented" });
  });

  // PATCH /admin/staff/:id/status
  app.patch("/admin/staff/:id/status", async (request, reply) => {
    // TODO: auth/permission (admin/manager)
    // TODO: validate params+body via Zod: { id, status }
    // TODO: service.updateStaffStatus(...)
    return reply.code(501).send({ message: "Not implemented" });
  });

  // DELETE /admin/staff/:id (soft delete)
  app.delete("/admin/staff/:id", async (request, reply) => {
    // TODO: auth/permission (admin)
    // TODO: validate params via Zod: { id }
    // TODO: service.softDeleteStaff(...)
    return reply.code(501).send({ message: "Not implemented" });
  });
}
