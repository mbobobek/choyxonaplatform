import type { FastifyInstance } from "fastify";
import { z } from "zod";

const roleEnum = z.enum(["Oshpaz", "Kasser", "Ofitsiant", "BoshOfitsiant", "Menejer"]);
const statusEnum = z.enum(["active", "inactive"]);

const idParamsSchema = z.object({
  id: z.string().min(10).max(60),
});

const listQuerySchema = z.object({
  status: statusEnum.optional(),
  role: roleEnum.optional(),
  q: z.string().min(1).max(80).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const createBodySchema = z.object({
  fullName: z.string().min(2).max(80),
  phone: z.string().min(7).max(20).optional(),
  role: roleEnum,
  salary: z.coerce.number().int().min(0).max(1000000000),
  hiredAt: z.string().datetime().optional(),
});

const updateBodySchema = createBodySchema.partial();

const updateStatusBodySchema = z.object({
  status: statusEnum,
});

function badRequest(reply: any, issues: any) {
  return reply.code(400).send({ message: "Validation error", issues });
}

export async function registerAdminStaffRoutes(app: FastifyInstance) {
  // NOTE: This module is intentionally NOT wired in main.ts yet.

  // GET /admin/staff?status=&role=&q=&page=&limit=
  app.get("/admin/staff", async (request, reply) => {
    const parsed = listQuerySchema.safeParse(request.query);
    if (!parsed.success) return badRequest(reply, parsed.error.issues);

    // TODO: auth/permission (admin/manager)
    // TODO: service.listStaff(parsed.data)
    return reply.code(501).send({ message: "Not implemented" });
  });

  // POST /admin/staff
  app.post("/admin/staff", async (request, reply) => {
    const parsed = createBodySchema.safeParse(request.body);
    if (!parsed.success) return badRequest(reply, parsed.error.issues);

    // TODO: auth/permission (admin)
    // TODO: service.createStaff(parsed.data)
    return reply.code(501).send({ message: "Not implemented" });
  });

  // GET /admin/staff/:id
  app.get("/admin/staff/:id", async (request, reply) => {
    const parsedParams = idParamsSchema.safeParse(request.params);
    if (!parsedParams.success) return badRequest(reply, parsedParams.error.issues);

    // TODO: auth/permission (admin/manager)
    // TODO: service.getStaffById(parsedParams.data.id)
    return reply.code(501).send({ message: "Not implemented" });
  });

  // PUT /admin/staff/:id
  app.put("/admin/staff/:id", async (request, reply) => {
    const parsedParams = idParamsSchema.safeParse(request.params);
    if (!parsedParams.success) return badRequest(reply, parsedParams.error.issues);

    const parsedBody = updateBodySchema.safeParse(request.body);
    if (!parsedBody.success) return badRequest(reply, parsedBody.error.issues);

    // TODO: auth/permission (admin)
    // TODO: service.updateStaff(parsedParams.data.id, parsedBody.data)
    return reply.code(501).send({ message: "Not implemented" });
  });

  // PATCH /admin/staff/:id/status
  app.patch("/admin/staff/:id/status", async (request, reply) => {
    const parsedParams = idParamsSchema.safeParse(request.params);
    if (!parsedParams.success) return badRequest(reply, parsedParams.error.issues);

    const parsedBody = updateStatusBodySchema.safeParse(request.body);
    if (!parsedBody.success) return badRequest(reply, parsedBody.error.issues);

    // TODO: auth/permission (admin/manager)
    // TODO: service.updateStaffStatus(parsedParams.data.id, parsedBody.data.status)
    return reply.code(501).send({ message: "Not implemented" });
  });

  // DELETE /admin/staff/:id (soft delete)
  app.delete("/admin/staff/:id", async (request, reply) => {
    const parsedParams = idParamsSchema.safeParse(request.params);
    if (!parsedParams.success) return badRequest(reply, parsedParams.error.issues);

    // TODO: auth/permission (admin)
    // TODO: service.softDeleteStaff(parsedParams.data.id)
    return reply.code(501).send({ message: "Not implemented" });
  });
}
