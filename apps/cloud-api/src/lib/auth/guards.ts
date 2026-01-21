import type { FastifyInstance } from "fastify";

type JwtPayload = Record<string, unknown> & { scope?: string };

function getBearerToken(authHeader: unknown): string | null {
  if (typeof authHeader !== "string") return null;
  if (!authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice("Bearer ".length).trim();
  return token.length ? token : null;
}

export function makeRequireScope(app: FastifyInstance, allowedScopes: string[]) {
  return async (request: any, reply: any): Promise<JwtPayload | null> => {
    const token = getBearerToken(request.headers?.authorization);
    if (!token) {
      await reply.status(401).send({ error: "unauthorized" });
      return null;
    }

    let payload: JwtPayload;
    try {
      payload = (await app.jwt.verify(token)) as JwtPayload;
    } catch {
      await reply.status(401).send({ error: "unauthorized" });
      return null;
    }

    const scope = typeof payload.scope === "string" ? payload.scope : undefined;
    if (!scope || !allowedScopes.includes(scope)) {
      await reply.status(403).send({ error: "forbidden" });
      return null;
    }

    return payload;
  };
}

// Strict guards (recommended future replacement for current requireAdmin/requireCustomerSession)
export function makeRequireAdmin(app: FastifyInstance) {
  return makeRequireScope(app, ["admin"]);
}

export function makeRequireStaff(app: FastifyInstance) {
  return makeRequireScope(app, ["staff"]);
}

export function makeRequireCustomer(app: FastifyInstance) {
  return makeRequireScope(app, ["customer"]);
}
