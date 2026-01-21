import { mkdir } from 'fs/promises';
import path from 'path';
import { randomInt, randomUUID } from 'crypto';
import fastify from 'fastify';
import fastifyCors from '@fastify/cors';
import fastifyHelmet from '@fastify/helmet';
import fastifyJwt from '@fastify/jwt';
import fastifyMultipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import type { Prisma } from '@prisma/client';
import { Server as SocketIOServer } from 'socket.io';
import { z } from 'zod';
import { prisma } from './lib/prisma.js';
import {
  extractKeyFromPublicUrl,
  resolveS3PublicUrl,
  uploadObjectToS3,
} from './lib/s3.js';
import rateLimitPlugin from './plugins/rateLimit.js';

// Cloud API is internet-facing and not real-time.
// It will store canonical copies for reporting/audit.
// Local-node remains the source of truth on LAN and for live operations.

const JWT_SECRET = process.env.CLOUD_JWT_SECRET ?? 'cloud-secret';
const uuid = z.string().uuid({ message: 'Expected UUID' });
const optionalUuid = uuid.optional();
const nullableOptionalUuid = uuid.nullable().optional();

const formatDayKey = (date: Date) =>
  date.toISOString().slice(0, 10).replace(/-/g, '');

const formatPublicNo = (dayKey: string, sequence: number) =>
  `${dayKey}-${String(sequence).padStart(4, '0')}`;

const ROOM_PUBLIC_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_SESSION_DEFAULT_MAX = 2;
const ROOM_SESSION_DEFAULT_TTL_MINUTES = 30;
const ROOM_SESSION_MAX = Number.parseInt(
  process.env.ROOM_SESSION_MAX ?? String(ROOM_SESSION_DEFAULT_MAX),
  10
);
const ROOM_SESSION_TTL_MINUTES = Number.parseInt(
  process.env.ROOM_SESSION_TTL_MINUTES ??
    String(ROOM_SESSION_DEFAULT_TTL_MINUTES),
  10
);
const ROOM_SESSION_TTL_MS =
  (Number.isFinite(ROOM_SESSION_TTL_MINUTES)
    ? ROOM_SESSION_TTL_MINUTES
    : ROOM_SESSION_DEFAULT_TTL_MINUTES) *
  60 *
  1000;
const MAX_ACTIVE_ROOM_SESSIONS = Math.max(
  1,
  Number.isFinite(ROOM_SESSION_MAX) ? ROOM_SESSION_MAX : ROOM_SESSION_DEFAULT_MAX
);
const UPLOADS_DIR =
  process.env.UPLOADS_DIR ?? path.resolve(process.cwd(), 'uploads');
const UPLOADS_URL_PREFIX = '/uploads/';
const MAX_UPLOAD_SIZE_BYTES = Number.parseInt(
  process.env.MAX_UPLOAD_SIZE_BYTES ?? String(10 * 1024 * 1024),
  10
);

const generateRoomPublicCode = () => {
  let code = 'R-';
  for (let i = 0; i < 6; i += 1) {
    code += ROOM_PUBLIC_CODE_ALPHABET[randomInt(ROOM_PUBLIC_CODE_ALPHABET.length)];
  }
  return code;
};

const allocateRoomPublicCode = async (tx: Prisma.TransactionClient) => {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = generateRoomPublicCode();
    const exists = await tx.room.findUnique({
      where: { publicCode: code },
      select: { id: true },
    });
    if (!exists) {
      return code;
    }
  }
  throw new Error('Failed to allocate room public code');
};

const buildSessionExpiry = () =>
  new Date(Date.now() + ROOM_SESSION_TTL_MS);

const isUniqueConstraintError = (err: unknown) => {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: string }).code)
      : '';
  return code === 'P2002';
};

const allocatePublicNoTx = async (
  tx: Prisma.TransactionClient,
  tenantId: string,
  venueId: string,
  createdAt: Date
) => {
  const dayKey = formatDayKey(createdAt);
  const counter = await tx.orderCounter.upsert({
    where: {
      tenantId_venueId_dayKey: {
        tenantId,
        venueId,
        dayKey,
      },
    },
    update: { next: { increment: 1 } },
    create: { tenantId, venueId, dayKey, next: 2 },
    select: { next: true },
  });
  const seq = counter.next - 1;
  return { publicNo: formatPublicNo(dayKey, seq), dayKey, seq };
};

const app = fastify();
const io = new SocketIOServer(app.server, {
  cors: { origin: 'http://localhost:5173' },
});

io.on('connection', (socket) => {
  socket.on('join', (payload: { tenantCode?: string; venueId?: string }) => {
    const tenantCode =
      typeof payload?.tenantCode === 'string' ? payload.tenantCode : '';
    const venueId =
      typeof payload?.venueId === 'string' ? payload.venueId : '';
    if (venueId) {
      socket.join(`venue:${venueId}`);
    }
    if (tenantCode) {
      socket.join(`tenant:${tenantCode}`);
    }
  });
});

app.register(fastifyHelmet);
app.register(fastifyCors, { origin: 'http://localhost:5173' });
await app.register(rateLimitPlugin);
await mkdir(UPLOADS_DIR, { recursive: true });
app.register(fastifyStatic, {
  root: UPLOADS_DIR,
  prefix: UPLOADS_URL_PREFIX,
});
app.register(fastifyMultipart, {
  limits: { fileSize: MAX_UPLOAD_SIZE_BYTES },
});
app.register(fastifyJwt, { secret: JWT_SECRET });
app.setErrorHandler((err, _request, reply) => {
  if (
    err &&
    typeof err === 'object' &&
    'code' in err &&
    (err as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE'
  ) {
    return reply.status(413).send({ error: 'FILE_TOO_LARGE' });
  }
  return reply.send(err);
});
if (process.env.NODE_ENV !== 'production') {
  app.addHook('onError', async (request, _reply, error) => {
    if (request.url?.startsWith('/admin/uploads')) {
      console.error(
        'UPLOAD_TRACE onError',
        {
          requestId: request.id,
          method: request.method,
          url: request.url,
        },
        error
      );
    }
  });
}

const getDatabaseTarget = () => {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) return null;
  try {
    const parsed = new URL(dbUrl);
    const dbName = parsed.pathname.replace(/^\//, '');
    const target = dbName ? `${parsed.host}/${dbName}` : parsed.host;
    return target || null;
  } catch {
    // ignore invalid database urls in diagnostics
  }
  return null;
};

const getMissingS3Env = () => {
  const required = [
    'S3_ENDPOINT',
    'S3_REGION',
    'S3_ACCESS_KEY',
    'S3_SECRET_KEY',
    'S3_BUCKET',
    'S3_PUBLIC_BASE_URL',
  ];
  return required.filter((key) => !process.env[key]);
};

const logStartupConfig = () => {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const adminBypass = process.env.ADMIN_BYPASS === 'true';
  const dbTarget = getDatabaseTarget() ?? 'unknown';
  console.log(
    `Startup config: NODE_ENV=${nodeEnv} ADMIN_BYPASS=${adminBypass} DATABASE_URL=${dbTarget}`
  );
  if (nodeEnv === 'production' && adminBypass) {
    console.warn('ADMIN_BYPASS is ignored in production.');
  }
  const missingS3 = getMissingS3Env();
  if (missingS3.length) {
    console.warn(
      `S3 config missing (${missingS3.join(
        ', '
      )}). Uploads will fail and list endpoints will return legacy URLs.`
    );
  }
};

const requireAdmin = async (request: any, reply: any) => {
  const adminBypassEnabled = process.env.ADMIN_BYPASS === 'true';
  const isProduction = process.env.NODE_ENV === 'production';
  if (adminBypassEnabled && !isProduction) {
    return true;
  }
  const auth = request.headers.authorization;
  if (!auth?.startsWith('Bearer ')) {
    await reply.status(401).send({ error: 'unauthorized' });
    return false;
  }
  try {
    const payload = await app.jwt.verify(auth.replace('Bearer ', ''));
    if (
      payload &&
      typeof payload === 'object' &&
      'scope' in payload &&
      (payload as { scope?: string }).scope === 'customer'
    ) {
      await reply.status(401).send({ error: 'unauthorized' });
      return false;
    }
    return true;
  } catch {
    await reply.status(401).send({ error: 'unauthorized' });
    return false;
  }
};

const logRoomSessionEvent = async (input: {
  tx?: Prisma.TransactionClient;
  roomId: string;
  sessionId?: string | null;
  type: 'ROOM_ENTER' | 'ROOM_FULL' | 'ROOM_LEAVE' | 'SESSION_REFRESH' | 'ORDER_CREATE';
  deviceId?: string | null;
  ip?: string | null;
  meta?: Prisma.InputJsonValue | null;
}) => {
  const client = input.tx ?? prisma;
  try {
    await client.roomSessionEvent.create({
      data: {
        roomId: input.roomId,
        sessionId: input.sessionId ?? null,
        type: input.type,
        deviceId: input.deviceId ?? null,
        ip: input.ip ?? null,
        meta: input.meta ?? undefined,
      },
    });
  } catch (err) {
    if (process.env.NODE_ENV !== 'production') {
      console.error('Room session event log failed', err);
    }
  }
};

const requireCustomerSession = async (request: any, reply: any) => {
  const auth = request.headers.authorization;
  if (!auth?.startsWith('Bearer ')) {
    await reply.status(401).send({ error: 'unauthorized' });
    return null;
  }
  let payload: {
    scope?: string;
    roomId?: string;
    sessionId?: string;
    jti?: string;
  };
  try {
    payload = (await app.jwt.verify(auth.replace('Bearer ', ''))) as {
      scope?: string;
      roomId?: string;
      sessionId?: string;
      jti?: string;
    };
  } catch {
    await reply.status(401).send({ error: 'unauthorized' });
    return null;
  }
  if (
    payload.scope !== 'customer' ||
    !payload.roomId ||
    !payload.sessionId ||
    !payload.jti
  ) {
    await reply.status(403).send({ error: 'forbidden' });
    return null;
  }
  const session = await prisma.roomSession.findUnique({
    where: { id: payload.sessionId },
    select: { id: true, roomId: true, tokenId: true, status: true, expiresAt: true },
  });
  if (!session || session.roomId !== payload.roomId) {
    await reply.status(401).send({ error: 'unauthorized' });
    return null;
  }
  if (session.tokenId !== payload.jti) {
    await reply.status(401).send({ error: 'unauthorized' });
    return null;
  }
  const now = new Date();
  if (session.status !== 'ACTIVE') {
    await reply.status(403).send({ error: 'session_closed' });
    return null;
  }
  if (session.expiresAt <= now) {
    await prisma.roomSession.update({
      where: { id: session.id },
      data: { status: 'EXPIRED' },
    });
    await reply.status(401).send({ error: 'session_expired' });
    return null;
  }
  return { session, payload };
};

const resolveTenantIdFromQueryOrThrow = async (
  query: { tenantId?: string; tenantCode?: string },
  reply: any
): Promise<string | null> => {
  if (query.tenantId) {
    return query.tenantId;
  }
  if (query.tenantCode) {
    const tenant = await prisma.tenant.findUnique({
      where: { code: query.tenantCode },
      select: { id: true },
    });
    if (!tenant) {
      await reply.status(404).send({ error: 'TENANT_NOT_FOUND' });
      return null;
    }
    return tenant.id;
  }
  await reply.status(400).send({ error: 'TENANT_REQUIRED' });
  return null;
};

const handleUuidPrismaError = (
  err: unknown,
  reply: any,
  fields: string[]
): boolean => {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: string }).code)
      : '';
  const message =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message?: string }).message)
      : '';
  if (code !== 'P2023' && !/uuid/i.test(message)) {
    return false;
  }
  const field =
    fields.find((candidate) => message.includes(candidate)) ??
    fields[0] ??
    'id';
  reply.status(400).send({
    error: 'invalid-payload',
    issues: { fieldErrors: { [field]: ['Expected UUID'] } },
  });
  return true;
};

const resolveVenueForTenant = async (
  tenantId: string,
  venueId: string,
  reply: any
): Promise<{ id: string } | null> => {
  const venue = await prisma.venue.findFirst({
    where: { id: venueId, tenantId },
    select: { id: true },
  });
  if (!venue) {
    await reply.status(404).send({ error: 'VENUE_NOT_FOUND' });
    return null;
  }
  return venue;
};

const ensureFallbackMenuCategory = async (
  tx: Prisma.TransactionClient,
  venueId: string
) => {
  const existing = await tx.menuCategory.findFirst({
    where: { venueId, name: MENU_FALLBACK_CATEGORY },
    select: { id: true },
  });
  if (existing) {
    return existing;
  }
  return tx.menuCategory.create({
    data: {
      venueId,
      name: MENU_FALLBACK_CATEGORY,
      sortOrder: 999,
      isActive: true,
    },
    select: { id: true },
  });
};

const ensureEmployeeCategories = async (
  tx: Prisma.TransactionClient,
  tenantId: string,
  venueId: string
) => {
  await tx.employeeCategory.createMany({
    data: DEFAULT_EMPLOYEE_CATEGORIES.map((name) => ({
      tenantId,
      venueId,
      name,
      isSystem: true,
    })),
    skipDuplicates: true,
  });
  await tx.employeeCategory.updateMany({
    where: {
      tenantId,
      venueId,
      name: { in: DEFAULT_EMPLOYEE_CATEGORIES },
      isSystem: false,
    },
    data: { isSystem: true },
  });
};

const updateOrderSnapshot = async (
  tx: Prisma.TransactionClient,
  orderId: string,
  options?: { publicNo?: string }
) => {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      tenantId: true,
      venueId: true,
      roomId: true,
      status: true,
      totalAmount: true,
      createdAt: true,
      publicNo: true,
    },
  });
  if (!order) {
    return;
  }

  const [sumResult, items, existingSnapshot, tenant, room, venue] =
    await Promise.all([
    tx.orderItem.aggregate({
      where: { orderId },
      _sum: { lineTotal: true },
    }),
    tx.orderItem.findMany({
      where: { orderId },
      select: {
        id: true,
        name: true,
        qty: true,
        unitPrice: true,
        lineTotal: true,
      },
      orderBy: { createdAt: 'asc' },
    }),
    tx.orderSnapshot.findUnique({
      where: { orderId },
      select: { completedAt: true, publicNo: true },
    }),
    tx.tenant.findUnique({
      where: { id: order.tenantId },
      select: { code: true },
    }),
    order.roomId
      ? tx.room.findUnique({
          where: { id: order.roomId },
          select: { name: true },
        })
      : Promise.resolve(null),
    tx.venue.findUnique({
      where: { id: order.venueId },
      select: { name: true },
    }),
  ]);

  const totalAmount = sumResult._sum.lineTotal ?? 0;
  if (order.totalAmount !== totalAmount) {
    await tx.order.update({
      where: { id: orderId },
      data: { totalAmount },
    });
  }

  const completedAt =
    order.status === 'COMPLETED'
      ? existingSnapshot?.completedAt ?? new Date()
      : null;

  const publicNo =
    options?.publicNo ?? existingSnapshot?.publicNo ?? order.publicNo ?? null;

  await tx.orderSnapshot.upsert({
    where: { orderId },
    update: {
      publicNo,
      tenantId: order.tenantId,
      venueId: order.venueId,
      roomId: order.roomId,
      nodeId: null,
      roomName: room?.name ?? null,
      venueName: venue?.name ?? null,
      status: order.status,
      items,
      totalPrice: totalAmount,
      completedAt,
    },
    create: {
      orderId: order.id,
      publicNo,
      tenantId: order.tenantId,
      venueId: order.venueId,
      roomId: order.roomId,
      nodeId: null,
      roomName: room?.name ?? null,
      venueName: venue?.name ?? null,
      status: order.status,
      items,
      totalPrice: totalAmount,
      completedAt,
      createdAt: order.createdAt,
    },
  });

  io.to(`venue:${order.venueId}`).emit('orders:changed', {
    venueId: order.venueId,
    orderId: order.id,
    status: order.status,
  });
  if (tenant?.code) {
    io.to(`tenant:${tenant.code}`).emit('orders:changed', {
      venueId: order.venueId,
      orderId: order.id,
      status: order.status,
    });
  }
};

app.get('/health', async () => ({ status: 'ok', service: 'cloud-api' }));

app.post('/sync/node/register', async (request, reply) => {
  const schema = z.object({
    tenantId: z.string().min(1),
    venueId: z.string().min(1),
    nodeId: z.string().min(1),
    name: z.string().min(1),
    lastSeenAt: z.string().datetime()
  });
  const parsed = schema.safeParse(request.body);
  if (!parsed.success) {
    return reply.status(400).send({ error: 'invalid-payload', issues: parsed.error.flatten() });
  }
  const { tenantId, venueId, nodeId, name, lastSeenAt } = parsed.data;
  try {
    await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.tenant.upsert({
        where: { id: tenantId },
        update: {},
        create: { id: tenantId, name: tenantId }
      });
      await tx.venue.upsert({
        where: { id: venueId },
        update: { tenantId },
        create: { id: venueId, tenantId, name: venueId }
      });
      await tx.node.upsert({
        where: { id: nodeId },
        update: { venueId, name, lastSeenAt: new Date(lastSeenAt) },
        create: { id: nodeId, venueId, name, lastSeenAt: new Date(lastSeenAt) }
      });
    });
    return { ok: true };
  } catch (err) {
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
});

app.post('/sync/orders/push', async (request, reply) => {
  const schema = z.object({
    tenantId: z.string().min(1),
    venueId: z.string().min(1),
    nodeId: z.string().min(1),
    roomId: z.string().min(1),
    items: z.array(z.object({ name: z.string(), qty: z.number().int().min(1) })),
    totalPrice: z.number().int(),
    completedAt: z.string().datetime()
  });
  const parsed = schema.safeParse(request.body);
  if (!parsed.success) {
    return reply.status(400).send({ error: 'invalid-payload', issues: parsed.error.flatten() });
  }
  const { tenantId, venueId, nodeId, roomId, items, totalPrice, completedAt } = parsed.data;
  const completedAtDate = new Date(completedAt);
  try {
    let result: { id: string } | null = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        result = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
          const room = await tx.room.upsert({
            where: { id: roomId },
            update: { venueId },
            create: {
              id: roomId,
              venueId,
              name: roomId,
              publicCode: await allocateRoomPublicCode(tx)
            },
            select: { id: true, publicCode: true }
          });
          if (!room.publicCode) {
            const publicCode = await allocateRoomPublicCode(tx);
            await tx.room.update({
              where: { id: room.id },
              data: { publicCode }
            });
          }
          const { publicNo } = await allocatePublicNoTx(
            tx,
            tenantId,
            venueId,
            completedAtDate
          );
          return tx.orderSnapshot.create({
            data: {
              publicNo,
              tenantId,
              venueId,
              nodeId,
              roomId,
              items,
              totalPrice,
              completedAt: completedAtDate
            }
          });
        });
        break;
      } catch (err) {
        if (!isUniqueConstraintError(err) || attempt === 2) {
          throw err;
        }
      }
    }
    if (!result) {
      throw new Error('Failed to allocate public order number');
    }
    return { ok: true, id: result.id };
  } catch (err) {
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
});

app.post(
  '/customer/rooms/:publicCode/enter',
  {
    config: {
      rateLimit: {
        max: 10,
        timeWindow: '1 minute',
        keyGenerator: (request: any) =>
          `${request.ip}:${request.params?.publicCode ?? ''}`,
      },
    },
  },
  async (request, reply) => {
    const paramsSchema = z.object({ publicCode: z.string().min(1) });
    const querySchema = z.object({ tenantCode: z.string().min(1).optional() });
    const bodySchema = z.object({
      deviceId: z.string().min(1).max(64).optional(),
    });
    const parsedParams = paramsSchema.safeParse(request.params);
    if (!parsedParams.success) {
      return reply.status(400).send({ error: 'invalid-params' });
    }
    const parsedQuery = querySchema.safeParse(request.query);
    if (!parsedQuery.success) {
      return reply.status(400).send({ error: 'invalid-query' });
    }
    const parsedBody = bodySchema.safeParse(request.body ?? {});
    if (!parsedBody.success) {
      return reply.status(400).send({ error: 'invalid-payload' });
    }
    const { publicCode } = parsedParams.data;
    const { tenantCode } = parsedQuery.data;
    const { deviceId } = parsedBody.data;

    const room = await prisma.room.findFirst({
      where: { publicCode },
      select: {
        id: true,
        name: true,
        publicCode: true,
        venue: { select: { tenant: { select: { code: true } } } },
      },
    });
    if (!room) {
      return reply.status(404).send({ error: 'ROOM_NOT_FOUND' });
    }
    if (tenantCode && room.venue.tenant.code && tenantCode !== room.venue.tenant.code) {
      return reply.status(404).send({ error: 'ROOM_NOT_FOUND' });
    }

    const now = new Date();
    await prisma.roomSession.updateMany({
      where: {
        roomId: room.id,
        status: 'ACTIVE',
        expiresAt: { lt: now },
      },
      data: { status: 'EXPIRED' },
    });

    const activeCount = await prisma.roomSession.count({
      where: {
        roomId: room.id,
        status: 'ACTIVE',
        expiresAt: { gt: now },
      },
    });

    if (activeCount >= MAX_ACTIVE_ROOM_SESSIONS) {
      await logRoomSessionEvent({
        roomId: room.id,
        type: 'ROOM_FULL',
        deviceId,
        ip: request.ip,
        meta: { activeCount },
      });
      return reply.status(409).send({
        code: 'ROOM_FULL',
        message: "Xona band, keyinroq urinib ko'ring.",
      });
    }

    const tokenId = randomUUID();
    const expiresAt = buildSessionExpiry();
    const session = await prisma.roomSession.create({
      data: {
        roomId: room.id,
        deviceId: deviceId ?? null,
        tokenId,
        status: 'ACTIVE',
        lastSeenAt: now,
        expiresAt,
      },
      select: { id: true },
    });

    await logRoomSessionEvent({
      roomId: room.id,
      sessionId: session.id,
      type: 'ROOM_ENTER',
      deviceId,
      ip: request.ip,
    });

    const token = app.jwt.sign(
      {
        scope: 'customer',
        roomId: room.id,
        sessionId: session.id,
        jti: tokenId,
      },
      { expiresIn: Math.floor(ROOM_SESSION_TTL_MS / 1000) }
    );

    return {
      token,
      expiresAt,
      room: {
        id: room.id,
        name: room.name,
        publicCode: room.publicCode,
      },
    };
  }
);

app.post(
  '/customer/session/refresh',
  { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
  async (request, reply) => {
    const auth = await requireCustomerSession(request, reply);
    if (!auth) return;
    const now = new Date();
    const tokenId = randomUUID();
    const expiresAt = buildSessionExpiry();
    await prisma.roomSession.update({
      where: { id: auth.session.id },
      data: {
        tokenId,
        lastSeenAt: now,
        expiresAt,
      },
    });
    await logRoomSessionEvent({
      roomId: auth.session.roomId,
      sessionId: auth.session.id,
      type: 'SESSION_REFRESH',
      ip: request.ip,
    });
    const token = app.jwt.sign(
      {
        scope: 'customer',
        roomId: auth.session.roomId,
        sessionId: auth.session.id,
        jti: tokenId,
      },
      { expiresIn: Math.floor(ROOM_SESSION_TTL_MS / 1000) }
    );
    return { token, expiresAt };
  }
);

app.post(
  '/customer/session/leave',
  { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
  async (request, reply) => {
    const auth = await requireCustomerSession(request, reply);
    if (!auth) return;
    await prisma.roomSession.update({
      where: { id: auth.session.id },
      data: { status: 'CLOSED', lastSeenAt: new Date() },
    });
    await logRoomSessionEvent({
      roomId: auth.session.roomId,
      sessionId: auth.session.id,
      type: 'ROOM_LEAVE',
      ip: request.ip,
    });
    return { ok: true };
  }
);

app.post(
  '/customer/orders/create',
  { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
  async (request, reply) => {
    const auth = await requireCustomerSession(request, reply);
    if (!auth) return;
    const schema = z.object({
      items: z
        .array(
          z.object({
            name: z.string().min(1),
            qty: z.number().int().min(1),
            unitPrice: z.number().int().min(0),
          })
        )
        .min(1),
      note: z.string().min(1).max(500).optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'invalid-payload', issues: parsed.error.flatten() });
    }
    const room = await prisma.room.findUnique({
      where: { id: auth.session.roomId },
      select: {
        id: true,
        name: true,
        venueId: true,
        venue: { select: { tenantId: true } },
      },
    });
    if (!room) {
      return reply.status(404).send({ error: 'ROOM_NOT_FOUND' });
    }
    const totalAmount = parsed.data.items.reduce(
      (sum, item) => sum + item.qty * item.unitPrice,
      0
    );
    const now = new Date();
    try {
      const result = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        const { publicNo } = await allocatePublicNoTx(
          tx,
          room.venue.tenantId,
          room.venueId,
          now
        );
        const order = await tx.order.create({
          data: {
            tenantId: room.venue.tenantId,
            venueId: room.venueId,
            roomId: room.id,
            status: 'PLACED',
            totalAmount,
            publicNo,
          },
        });
        await tx.orderItem.createMany({
          data: parsed.data.items.map((item) => ({
            orderId: order.id,
            name: item.name,
            qty: item.qty,
            unitPrice: item.unitPrice,
            lineTotal: item.qty * item.unitPrice,
          })),
        });
        await tx.orderEvent.create({
          data: {
            orderId: order.id,
            tenantId: room.venue.tenantId,
            venueId: room.venueId,
            type: 'ORDER_CREATED',
            actorType: 'table',
            actorId: auth.session.id,
            payload: parsed.data.note
              ? { note: parsed.data.note, publicNo }
              : { publicNo },
          },
        });
        await tx.roomSession.update({
          where: { id: auth.session.id },
          data: { lastSeenAt: now },
        });
        await updateOrderSnapshot(tx, order.id, { publicNo });
        await logRoomSessionEvent({
          tx,
          roomId: room.id,
          sessionId: auth.session.id,
          type: 'ORDER_CREATE',
          ip: request.ip,
          meta: { orderId: order.id, totalAmount },
        });
        return { orderId: order.id, publicNo };
      });
      return result;
    } catch (err) {
      request.log.error(err);
      return reply.status(500).send({ error: 'internal-error' });
    }
  }
);

app.get('/admin/tenants', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
  if (!(await requireAdmin(request, reply))) return;
  try {
    const tenants = await prisma.tenant.findMany({
      select: { id: true, name: true, code: true, createdAt: true },
      orderBy: { createdAt: 'asc' }
    });
    return { tenants };
  } catch (err) {
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
});

app.get('/admin/venues', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
  if (!(await requireAdmin(request, reply))) return;
  const schema = z.object({
    tenantId: z.string().min(1).optional(),
    tenantCode: z.string().min(1).optional(),
  });
  const parsed = schema.safeParse(request.query);
  if (!parsed.success) {
    return reply.status(400).send({ error: 'invalid-query', issues: parsed.error.flatten() });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsed.data, reply);
  if (!tenantId) return;
  try {
    const venues = await prisma.venue.findMany({
      where: { tenantId },
      select: { id: true, name: true, createdAt: true, tenantId: true },
      orderBy: { createdAt: 'asc' }
    });
    return { venues };
  } catch (err) {
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
});

const roomsQuerySchema = z.object({
  tenantId: optionalUuid,
  tenantCode: z.string().min(1).optional(),
  venueId: uuid,
});

const roomSeatCountSchema = z.number().int().min(1).max(6);

const roomsCreateSchema = z.object({
  tenantId: optionalUuid,
  tenantCode: z.string().min(1).optional(),
  venueId: uuid,
  name: z.string().trim().min(2).max(50),
  seatCount: roomSeatCountSchema.optional(),
});

const roomsUpdateSchema = z.object({
  name: z.string().trim().min(2).max(50),
  seatCount: roomSeatCountSchema.optional(),
});

const MENU_FALLBACK_CATEGORY = 'Boshqalar';
const menuNameSchema = z.string().trim().min(2).max(80);
const menuSortOrderSchema = z.number().int().min(0);
const menuIsActiveSchema = z.boolean();
const menuPriceSchema = z.number().int().min(0);
const menuImageUrlSchema = z
  .string()
  .trim()
  .min(1)
  .refine(
    (value) =>
      value.startsWith(UPLOADS_URL_PREFIX) || /^https?:\/\//i.test(value),
    { message: 'imageUrl must be /uploads or https url' }
  );
const menuImageKeySchema = z.string().trim().min(1).max(512);

const menuScopeSchema = z.object({
  tenantId: optionalUuid,
  tenantCode: z.string().min(1).optional(),
  venueId: uuid,
});

const menuCategoryCreateSchema = z.object({
  tenantId: optionalUuid,
  tenantCode: z.string().min(1).optional(),
  venueId: uuid,
  name: menuNameSchema,
  sortOrder: menuSortOrderSchema.optional(),
  isActive: menuIsActiveSchema.optional(),
});

const menuCategoryUpdateSchema = z.object({
  name: menuNameSchema.optional(),
  sortOrder: menuSortOrderSchema.optional(),
  isActive: menuIsActiveSchema.optional(),
});

const menuItemListSchema = menuScopeSchema.extend({
  categoryId: uuid.optional(),
});

const menuItemCreateSchema = z.object({
  tenantId: optionalUuid,
  tenantCode: z.string().min(1).optional(),
  venueId: uuid,
  categoryId: uuid,
  name: menuNameSchema,
  imageKey: menuImageKeySchema.optional(),
  imageUrl: menuImageUrlSchema.optional(),
  description: z.string().trim().max(500).optional(),
  price: menuPriceSchema.optional(),
  isActive: menuIsActiveSchema.optional(),
  sortOrder: menuSortOrderSchema.optional(),
});

const menuItemUpdateSchema = z.object({
  categoryId: uuid.optional(),
  name: menuNameSchema.optional(),
  imageKey: menuImageKeySchema.optional(),
  imageUrl: menuImageUrlSchema.optional(),
  description: z.string().trim().max(500).optional(),
  price: menuPriceSchema.optional(),
  isActive: menuIsActiveSchema.optional(),
  sortOrder: menuSortOrderSchema.optional(),
});

const menuUploadQuerySchema = z.object({
  tenantId: optionalUuid,
  tenantCode: z.string().min(1).optional(),
  venueId: uuid.optional(),
});

const DEFAULT_EMPLOYEE_CATEGORIES = [
  'Oshpaz',
  'Kasser',
  'Bosh ofitsant',
  'Ofitsant',
  'Menejer',
  'Yordamchi oshpaz',
  'Tozalovchi',
];

const employeeNameSchema = z.string().trim().min(2).max(120);
const employeePhoneSchema = z.string().trim().min(1).max(40);
const employeeCategoryNameSchema = z.string().trim().min(2).max(64);
const employeePositionSchema = z.string().trim().min(1).max(80);
const employeePositionUpdateSchema = z.string().trim().max(80);
const employeeCompensationSchema = z.object({
  salaryType: z.enum(['MONTHLY', 'HOURLY', 'SHIFT', 'MIXED']),
  baseAmount: z.number().int().min(0),
  note: z.string().trim().max(200).optional(),
});
const queryBooleanSchema = z.preprocess((value) => {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}, z.boolean());

const employeeScopeSchema = z.object({
  tenantId: optionalUuid,
  tenantCode: z.string().min(1).optional(),
  venueId: uuid,
});

const employeeScopeWithCodeSchema = z.object({
  tenantCode: z.string().min(1),
  venueId: uuid,
});

const employeeListSchema = employeeScopeWithCodeSchema.extend({
  isActive: queryBooleanSchema.optional(),
  categoryId: uuid.optional(),
  q: z.string().trim().min(1).optional(),
});

const employeeCategoryListSchema = employeeScopeSchema;

const employeeCategoryCreateSchema = employeeScopeSchema.extend({
  name: employeeCategoryNameSchema,
});

const employeeStatsSchema = employeeScopeWithCodeSchema;

const employeeCreateSchema = z.object({
  tenantId: optionalUuid,
  tenantCode: z.string().min(1).optional(),
  venueId: uuid,
  fullName: employeeNameSchema,
  phone: employeePhoneSchema,
  categoryId: uuid,
  positionTitle: employeePositionSchema.optional(),
  compensation: employeeCompensationSchema.optional(),
});

const employeeUpdateSchema = z.object({
  fullName: employeeNameSchema.optional(),
  phone: employeePhoneSchema.optional(),
  categoryId: uuid.optional(),
  positionTitle: employeePositionUpdateSchema.optional(),
  isActive: z.boolean().optional(),
  compensation: employeeCompensationSchema.optional(),
});

const normalizeBaseUrl = (value: string) =>
  value.endsWith('/') ? value.slice(0, -1) : value;

const getRequestBaseUrl = (request: any) => {
  const forwardedProto = request.headers['x-forwarded-proto'];
  const forwardedHost = request.headers['x-forwarded-host'];
  const protocol =
    typeof forwardedProto === 'string'
      ? forwardedProto.split(',')[0].trim()
      : request.protocol ?? 'http';
  const host =
    typeof forwardedHost === 'string'
      ? forwardedHost.split(',')[0].trim()
      : request.headers.host ?? '';
  if (!host) {
    return '';
  }
  return `${protocol}://${host}`;
};

const joinUrl = (base: string, pathValue: string) => {
  if (!base) {
    return pathValue;
  }
  const normalizedBase = normalizeBaseUrl(base);
  const normalizedPath = pathValue.startsWith('/') ? pathValue : `/${pathValue}`;
  return `${normalizedBase}${normalizedPath}`;
};

const resolveMenuImageUrl = (
  request: any,
  input: { imageKey?: string | null; imageUrl?: string | null }
) => {
  if (input.imageKey) {
    const publicUrl = resolveS3PublicUrl(input.imageKey);
    if (publicUrl) {
      return publicUrl;
    }
  }
  if (!input.imageUrl) {
    return null;
  }
  if (/^https?:\/\//i.test(input.imageUrl)) {
    return input.imageUrl;
  }
  const base = getRequestBaseUrl(request);
  return joinUrl(base, input.imageUrl);
};

const resolveImageKey = (input: {
  imageKey?: string;
  imageUrl?: string;
}) => {
  if (input.imageKey) {
    return input.imageKey;
  }
  if (input.imageUrl) {
    return extractKeyFromPublicUrl(input.imageUrl) ?? null;
  }
  return null;
};

const safeResolveMenuImageUrl = (
  request: any,
  input: { imageKey?: string | null; imageUrl?: string | null }
) => {
  try {
    return resolveMenuImageUrl(request, input) ?? '';
  } catch (err) {
    request.log?.warn(
      { err, requestId: request.id },
      'Menu image URL resolution failed'
    );
    return input.imageUrl ?? '';
  }
};

const isMissingColumnError = (err: unknown) => {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: string }).code)
      : '';
  const message =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message?: string }).message)
      : '';
  return code === 'P2022' || /column .* does not exist/i.test(message);
};

const listRoomsHandler = async (request: any, reply: any) => {
  if (!(await requireAdmin(request, reply))) return;
  const parsed = roomsQuerySchema.safeParse(request.query);
  if (!parsed.success) {
    return reply.status(400).send({ error: 'invalid-query', issues: parsed.error.flatten() });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsed.data, reply);
  if (!tenantId) return;
  const { venueId } = parsed.data;
  try {
    const venue = await prisma.venue.findFirst({
      where: { id: venueId, tenantId },
      select: { id: true },
    });
    if (!venue) {
      return reply.status(404).send({ error: 'VENUE_NOT_FOUND' });
    }
    const rooms = await prisma.room.findMany({
      where: { venueId },
      select: {
        id: true,
        name: true,
        seatCount: true,
        publicCode: true,
        venueId: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });
    return { rooms };
  } catch (err) {
    if (handleUuidPrismaError(err, reply, ['venueId', 'tenantId'])) {
      return;
    }
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
};

const createRoomHandler = async (request: any, reply: any) => {
  if (!(await requireAdmin(request, reply))) return;
  const parsed = roomsCreateSchema.safeParse(request.body);
  if (!parsed.success) {
    return reply.status(400).send({ error: 'invalid-payload', issues: parsed.error.flatten() });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsed.data, reply);
  if (!tenantId) return;
  const { venueId, name, seatCount } = parsed.data;
  const venue = await prisma.venue.findFirst({
    where: { id: venueId, tenantId },
    select: { id: true },
  });
  if (!venue) {
    return reply.status(404).send({ error: 'VENUE_NOT_FOUND' });
  }
  try {
    let room: {
      id: string;
      name: string;
      seatCount: number;
      publicCode: string | null;
      venueId: string;
      createdAt: Date;
    } | null = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        room = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
          const publicCode = await allocateRoomPublicCode(tx);
          return tx.room.create({
            data: {
              venueId,
              name,
              publicCode,
              ...(typeof seatCount === 'number' ? { seatCount } : {}),
            },
            select: {
              id: true,
              name: true,
              seatCount: true,
              publicCode: true,
              venueId: true,
              createdAt: true,
            },
          });
        });
        break;
      } catch (err) {
        if (!isUniqueConstraintError(err) || attempt === 2) {
          throw err;
        }
      }
    }
    if (!room) {
      throw new Error('Failed to create room');
    }
    return { room };
  } catch (err) {
    if (handleUuidPrismaError(err, reply, ['venueId', 'tenantId'])) {
      return;
    }
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
};

const updateRoomHandler = async (request: any, reply: any) => {
  if (!(await requireAdmin(request, reply))) return;
  const paramsSchema = z.object({ id: uuid });
  const parsedParams = paramsSchema.safeParse(request.params);
  if (!parsedParams.success) {
    return reply.status(400).send({ error: 'invalid-params', issues: parsedParams.error.flatten() });
  }
  const parsedQuery = roomsQuerySchema.safeParse(request.query);
  if (!parsedQuery.success) {
    return reply.status(400).send({
      error: 'invalid-query',
      issues: parsedQuery.error.flatten(),
    });
  }
  const parsedBody = roomsUpdateSchema.safeParse(request.body);
  if (!parsedBody.success) {
    return reply.status(400).send({
      error: 'invalid-payload',
      issues: parsedBody.error.flatten(),
    });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsedQuery.data, reply);
  if (!tenantId) return;
  const { venueId } = parsedQuery.data;
  try {
    const venue = await prisma.venue.findFirst({
      where: { id: venueId, tenantId },
      select: { id: true },
    });
    if (!venue) {
      return reply.status(404).send({ error: 'VENUE_NOT_FOUND' });
    }
    const existing = await prisma.room.findFirst({
      where: {
        id: parsedParams.data.id,
        venueId,
      },
      select: { id: true },
    });
    if (!existing) {
      return reply.status(404).send({ error: 'ROOM_NOT_FOUND' });
    }
    const { name, seatCount } = parsedBody.data;
    const room = await prisma.room.update({
      where: { id: parsedParams.data.id },
      data: {
        name,
        ...(typeof seatCount === 'number' ? { seatCount } : {}),
      },
      select: {
        id: true,
        name: true,
        seatCount: true,
        publicCode: true,
        venueId: true,
        createdAt: true,
      },
    });
    return { room };
  } catch (err) {
    if (handleUuidPrismaError(err, reply, ['venueId', 'tenantId'])) {
      return;
    }
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
};

const deleteRoomHandler = async (request: any, reply: any) => {
  if (!(await requireAdmin(request, reply))) return;
  const paramsSchema = z.object({ id: uuid });
  const parsedParams = paramsSchema.safeParse(request.params);
  if (!parsedParams.success) {
    return reply.status(400).send({ error: 'invalid-params', issues: parsedParams.error.flatten() });
  }
  const parsedQuery = roomsQuerySchema.safeParse(request.query);
  if (!parsedQuery.success) {
    return reply.status(400).send({ error: 'invalid-query', issues: parsedQuery.error.flatten() });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsedQuery.data, reply);
  if (!tenantId) return;
  const { venueId } = parsedQuery.data;
  try {
    const venue = await prisma.venue.findFirst({
      where: { id: venueId, tenantId },
      select: { id: true },
    });
    if (!venue) {
      return reply.status(404).send({ error: 'VENUE_NOT_FOUND' });
    }
    const room = await prisma.room.findFirst({
      where: {
        id: parsedParams.data.id,
        venueId,
      },
      select: { id: true },
    });
    if (!room) {
      return reply.status(404).send({ error: 'ROOM_NOT_FOUND' });
    }
    await prisma.room.delete({ where: { id: room.id } });
    return { ok: true };
  } catch (err) {
    if (handleUuidPrismaError(err, reply, ['venueId', 'tenantId'])) {
      return;
    }
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
};

const listMenuCategoriesHandler = async (request: any, reply: any) => {
  if (!(await requireAdmin(request, reply))) return;
  const parsed = menuScopeSchema.safeParse(request.query);
  if (!parsed.success) {
    return reply.status(400).send({ error: 'invalid-query', issues: parsed.error.flatten() });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsed.data, reply);
  if (!tenantId) return;
  const { venueId } = parsed.data;
  try {
    const venue = await resolveVenueForTenant(tenantId, venueId, reply);
    if (!venue) return;
    const categories = await prisma.menuCategory.findMany({
      where: { venueId },
      select: { id: true, name: true, sortOrder: true, isActive: true, createdAt: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return { categories };
  } catch (err) {
    if (handleUuidPrismaError(err, reply, ['venueId', 'tenantId'])) {
      return;
    }
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
};

const createMenuCategoryHandler = async (request: any, reply: any) => {
  if (!(await requireAdmin(request, reply))) return;
  const parsed = menuCategoryCreateSchema.safeParse(request.body);
  if (!parsed.success) {
    return reply.status(400).send({ error: 'invalid-payload', issues: parsed.error.flatten() });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsed.data, reply);
  if (!tenantId) return;
  const { venueId, name, sortOrder, isActive } = parsed.data;
  try {
    const venue = await resolveVenueForTenant(tenantId, venueId, reply);
    if (!venue) return;
    const category = await prisma.menuCategory.create({
      data: {
        venueId,
        name,
        sortOrder: sortOrder ?? 0,
        isActive: isActive ?? true,
      },
      select: { id: true, name: true, sortOrder: true, isActive: true, createdAt: true },
    });
    return { category };
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return reply.status(409).send({ error: 'CATEGORY_EXISTS' });
    }
    if (handleUuidPrismaError(err, reply, ['venueId', 'tenantId'])) {
      return;
    }
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
};

const updateMenuCategoryHandler = async (request: any, reply: any) => {
  if (!(await requireAdmin(request, reply))) return;
  const paramsSchema = z.object({ id: uuid });
  const parsedParams = paramsSchema.safeParse(request.params);
  if (!parsedParams.success) {
    return reply.status(400).send({ error: 'invalid-params', issues: parsedParams.error.flatten() });
  }
  const parsedQuery = menuScopeSchema.safeParse(request.query);
  if (!parsedQuery.success) {
    return reply.status(400).send({ error: 'invalid-query', issues: parsedQuery.error.flatten() });
  }
  const parsedBody = menuCategoryUpdateSchema.safeParse(request.body);
  if (!parsedBody.success) {
    return reply.status(400).send({ error: 'invalid-payload', issues: parsedBody.error.flatten() });
  }
  if (Object.keys(parsedBody.data).length === 0) {
    return reply.status(400).send({ error: 'invalid-payload', issues: { formErrors: ['Empty payload'] } });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsedQuery.data, reply);
  if (!tenantId) return;
  const { venueId } = parsedQuery.data;
  try {
    const venue = await resolveVenueForTenant(tenantId, venueId, reply);
    if (!venue) return;
    const existing = await prisma.menuCategory.findFirst({
      where: { id: parsedParams.data.id, venueId },
      select: { id: true },
    });
    if (!existing) {
      return reply.status(404).send({ error: 'CATEGORY_NOT_FOUND' });
    }
    const category = await prisma.menuCategory.update({
      where: { id: parsedParams.data.id },
      data: {
        ...(parsedBody.data.name ? { name: parsedBody.data.name } : {}),
        ...(typeof parsedBody.data.sortOrder === 'number'
          ? { sortOrder: parsedBody.data.sortOrder }
          : {}),
        ...(typeof parsedBody.data.isActive === 'boolean'
          ? { isActive: parsedBody.data.isActive }
          : {}),
      },
      select: { id: true, name: true, sortOrder: true, isActive: true, createdAt: true },
    });
    return { category };
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return reply.status(409).send({ error: 'CATEGORY_EXISTS' });
    }
    if (handleUuidPrismaError(err, reply, ['venueId', 'tenantId'])) {
      return;
    }
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
};

const deleteMenuCategoryHandler = async (request: any, reply: any) => {
  if (!(await requireAdmin(request, reply))) return;
  const paramsSchema = z.object({ id: uuid });
  const parsedParams = paramsSchema.safeParse(request.params);
  if (!parsedParams.success) {
    return reply.status(400).send({ error: 'invalid-params', issues: parsedParams.error.flatten() });
  }
  const parsedQuery = menuScopeSchema.safeParse(request.query);
  if (!parsedQuery.success) {
    return reply.status(400).send({ error: 'invalid-query', issues: parsedQuery.error.flatten() });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsedQuery.data, reply);
  if (!tenantId) return;
  const { venueId } = parsedQuery.data;
  try {
    const venue = await resolveVenueForTenant(tenantId, venueId, reply);
    if (!venue) return;
    const category = await prisma.menuCategory.findFirst({
      where: { id: parsedParams.data.id, venueId },
      select: { id: true, name: true },
    });
    if (!category) {
      return reply.status(404).send({ error: 'CATEGORY_NOT_FOUND' });
    }
    if (category.name.trim().toLowerCase() === MENU_FALLBACK_CATEGORY.toLowerCase()) {
      return reply.status(400).send({ error: 'CATEGORY_PROTECTED' });
    }
    await prisma.$transaction(async (tx) => {
      const fallback = await ensureFallbackMenuCategory(tx, venueId);
      await tx.menuItem.updateMany({
        where: { venueId, categoryId: category.id },
        data: { categoryId: fallback.id },
      });
      await tx.menuCategory.update({
        where: { id: category.id },
        data: { isActive: false },
      });
    });
    return { ok: true };
  } catch (err) {
    if (handleUuidPrismaError(err, reply, ['venueId', 'tenantId'])) {
      return;
    }
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
};

const listMenuItemsHandler = async (request: any, reply: any) => {
  if (!(await requireAdmin(request, reply))) return;
  const parsed = menuItemListSchema.safeParse(request.query);
  if (!parsed.success) {
    return reply.status(400).send({ error: 'invalid-query', issues: parsed.error.flatten() });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsed.data, reply);
  if (!tenantId) return;
  const { venueId, categoryId } = parsed.data;
  try {
    const venue = await resolveVenueForTenant(tenantId, venueId, reply);
    if (!venue) return;
    const fetchItems = async (includeImageMeta: boolean) =>
      prisma.menuItem.findMany({
        where: {
          venueId,
          ...(categoryId ? { categoryId } : {}),
        },
        select: {
          id: true,
          name: true,
          ...(includeImageMeta ? { imageKey: true, imageUpdatedAt: true } : {}),
          imageUrl: true,
          description: true,
          price: true,
          isActive: true,
          sortOrder: true,
          categoryId: true,
          createdAt: true,
        },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      });
    let items: Array<{
      id: string;
      name: string;
      imageKey?: string | null;
      imageUrl: string | null;
      imageUpdatedAt?: Date | null;
      description: string | null;
      price: number | null;
      isActive: boolean;
      sortOrder: number;
      categoryId: string;
      createdAt: Date;
    }> = [];
    try {
      items = await fetchItems(true);
    } catch (err) {
      if (isMissingColumnError(err)) {
        request.log?.warn(
          { err, requestId: request.id },
          'Menu items query fell back to legacy schema'
        );
        items = (await fetchItems(false)).map((item) => ({
          ...item,
          imageKey: null,
          imageUpdatedAt: null,
        }));
      } else {
        throw err;
      }
    }
    return {
      items: items.map((item) => ({
        ...item,
        imageUrl: safeResolveMenuImageUrl(request, item),
      })),
    };
  } catch (err) {
    if (handleUuidPrismaError(err, reply, ['venueId', 'tenantId', 'categoryId'])) {
      return;
    }
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(
      { err, requestId: request.id },
      'Menu items list failed'
    );
    return reply.status(500).send({ error: 'internal-error' });
  }
};

const createMenuItemHandler = async (request: any, reply: any) => {
  if (!(await requireAdmin(request, reply))) return;
  const parsed = menuItemCreateSchema.safeParse(request.body);
  if (!parsed.success) {
    return reply.status(400).send({ error: 'invalid-payload', issues: parsed.error.flatten() });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsed.data, reply);
  if (!tenantId) return;
  const {
    venueId,
    categoryId,
    name,
    imageKey,
    imageUrl,
    description,
    price,
    isActive,
    sortOrder,
  } = parsed.data;
  try {
    const venue = await resolveVenueForTenant(tenantId, venueId, reply);
    if (!venue) return;
    const category = await prisma.menuCategory.findFirst({
      where: { id: categoryId, venueId },
      select: { id: true },
    });
    if (!category) {
      return reply.status(404).send({ error: 'CATEGORY_NOT_FOUND' });
    }
    const resolvedImageKey = resolveImageKey({ imageKey, imageUrl });
    const imagePayload = resolvedImageKey
      ? {
          imageKey: resolvedImageKey,
          imageUrl: null,
          imageUpdatedAt: new Date(),
        }
      : imageUrl
      ? { imageUrl, imageUpdatedAt: new Date() }
      : {};
    const item = await prisma.menuItem.create({
      data: {
        venueId,
        categoryId,
        name,
        ...imagePayload,
        description,
        price,
        isActive: isActive ?? true,
        sortOrder: sortOrder ?? 0,
      },
      select: {
        id: true,
        name: true,
        imageKey: true,
        imageUrl: true,
        imageUpdatedAt: true,
        description: true,
        price: true,
        isActive: true,
        sortOrder: true,
        categoryId: true,
        createdAt: true,
      },
    });
    return {
      item: {
        ...item,
        imageUrl: safeResolveMenuImageUrl(request, item),
      },
    };
  } catch (err) {
    if (handleUuidPrismaError(err, reply, ['venueId', 'tenantId', 'categoryId'])) {
      return;
    }
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
};

const updateMenuItemHandler = async (request: any, reply: any) => {
  if (!(await requireAdmin(request, reply))) return;
  const paramsSchema = z.object({ id: uuid });
  const parsedParams = paramsSchema.safeParse(request.params);
  if (!parsedParams.success) {
    return reply.status(400).send({ error: 'invalid-params', issues: parsedParams.error.flatten() });
  }
  const parsedQuery = menuScopeSchema.safeParse(request.query);
  if (!parsedQuery.success) {
    return reply.status(400).send({ error: 'invalid-query', issues: parsedQuery.error.flatten() });
  }
  const parsedBody = menuItemUpdateSchema.safeParse(request.body);
  if (!parsedBody.success) {
    return reply.status(400).send({ error: 'invalid-payload', issues: parsedBody.error.flatten() });
  }
  if (Object.keys(parsedBody.data).length === 0) {
    return reply.status(400).send({ error: 'invalid-payload', issues: { formErrors: ['Empty payload'] } });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsedQuery.data, reply);
  if (!tenantId) return;
  const { venueId } = parsedQuery.data;
  try {
    const venue = await resolveVenueForTenant(tenantId, venueId, reply);
    if (!venue) return;
    const existing = await prisma.menuItem.findFirst({
      where: { id: parsedParams.data.id, venueId },
      select: { id: true },
    });
    if (!existing) {
      return reply.status(404).send({ error: 'ITEM_NOT_FOUND' });
    }
    if (parsedBody.data.categoryId) {
      const category = await prisma.menuCategory.findFirst({
        where: { id: parsedBody.data.categoryId, venueId },
        select: { id: true },
      });
      if (!category) {
        return reply.status(404).send({ error: 'CATEGORY_NOT_FOUND' });
      }
    }
    const hasImageKey = typeof parsedBody.data.imageKey === 'string';
    const hasImageUrl = typeof parsedBody.data.imageUrl === 'string';
    const resolvedImageKey = resolveImageKey({
      imageKey: parsedBody.data.imageKey,
      imageUrl: parsedBody.data.imageUrl,
    });
    const imageUpdate =
      hasImageKey || hasImageUrl
        ? resolvedImageKey
          ? {
              imageKey: resolvedImageKey,
              imageUrl: null,
              imageUpdatedAt: new Date(),
            }
          : {
              imageKey: null,
              imageUrl: parsedBody.data.imageUrl ?? null,
              imageUpdatedAt: new Date(),
            }
        : {};
    const item = await prisma.menuItem.update({
      where: { id: parsedParams.data.id },
      data: {
        ...(parsedBody.data.categoryId ? { categoryId: parsedBody.data.categoryId } : {}),
        ...(parsedBody.data.name ? { name: parsedBody.data.name } : {}),
        ...imageUpdate,
        ...(typeof parsedBody.data.description === 'string'
          ? { description: parsedBody.data.description }
          : {}),
        ...(typeof parsedBody.data.price === 'number' ? { price: parsedBody.data.price } : {}),
        ...(typeof parsedBody.data.isActive === 'boolean'
          ? { isActive: parsedBody.data.isActive }
          : {}),
        ...(typeof parsedBody.data.sortOrder === 'number'
          ? { sortOrder: parsedBody.data.sortOrder }
          : {}),
      },
      select: {
        id: true,
        name: true,
        imageKey: true,
        imageUrl: true,
        imageUpdatedAt: true,
        description: true,
        price: true,
        isActive: true,
        sortOrder: true,
        categoryId: true,
        createdAt: true,
      },
    });
    return {
      item: {
        ...item,
        imageUrl: safeResolveMenuImageUrl(request, item),
      },
    };
  } catch (err) {
    if (handleUuidPrismaError(err, reply, ['venueId', 'tenantId', 'categoryId'])) {
      return;
    }
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
};

const deleteMenuItemHandler = async (request: any, reply: any) => {
  if (!(await requireAdmin(request, reply))) return;
  const paramsSchema = z.object({ id: uuid });
  const parsedParams = paramsSchema.safeParse(request.params);
  if (!parsedParams.success) {
    return reply.status(400).send({ error: 'invalid-params', issues: parsedParams.error.flatten() });
  }
  const parsedQuery = menuScopeSchema.safeParse(request.query);
  if (!parsedQuery.success) {
    return reply.status(400).send({ error: 'invalid-query', issues: parsedQuery.error.flatten() });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsedQuery.data, reply);
  if (!tenantId) return;
  const { venueId } = parsedQuery.data;
  try {
    const venue = await resolveVenueForTenant(tenantId, venueId, reply);
    if (!venue) return;
    const item = await prisma.menuItem.findFirst({
      where: { id: parsedParams.data.id, venueId },
      select: { id: true },
    });
    if (!item) {
      return reply.status(404).send({ error: 'ITEM_NOT_FOUND' });
    }
    await prisma.menuItem.delete({ where: { id: item.id } });
    return { ok: true };
  } catch (err) {
    if (handleUuidPrismaError(err, reply, ['venueId', 'tenantId'])) {
      return;
    }
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
};

const listEmployeesHandler = async (request: any, reply: any) => {
  if (!(await requireAdmin(request, reply))) return;
  const parsed = employeeListSchema.safeParse(request.query);
  if (!parsed.success) {
    return reply.status(400).send({ error: 'invalid-query', issues: parsed.error.flatten() });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsed.data, reply);
  if (!tenantId) return;
  const { venueId, isActive, categoryId, q } = parsed.data;
  try {
    const venue = await resolveVenueForTenant(tenantId, venueId, reply);
    if (!venue) return;
    const search = q?.trim();
    const employees = await prisma.employee.findMany({
      where: {
        tenantId,
        venueId,
        ...(typeof isActive === 'boolean' ? { isActive } : {}),
        ...(categoryId ? { categoryId } : {}),
        ...(search
          ? {
              OR: [
                { fullName: { contains: search, mode: 'insensitive' } },
                { phone: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        fullName: true,
        phone: true,
        positionTitle: true,
        isActive: true,
        categoryId: true,
        createdAt: true,
        updatedAt: true,
        category: { select: { name: true } },
      },
      orderBy: [{ createdAt: 'asc' }],
    });
    return {
      items: employees.map((employee) => {
        const { category, ...rest } = employee;
        return { ...rest, categoryName: category?.name ?? '' };
      }),
    };
  } catch (err) {
    if (handleUuidPrismaError(err, reply, ['venueId', 'tenantId'])) {
      return;
    }
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
};

const listEmployeeCategoriesHandler = async (request: any, reply: any) => {
  if (!(await requireAdmin(request, reply))) return;
  const parsed = employeeCategoryListSchema.safeParse(request.query);
  if (!parsed.success) {
    return reply.status(400).send({ error: 'invalid-query', issues: parsed.error.flatten() });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsed.data, reply);
  if (!tenantId) return;
  const { venueId } = parsed.data;
  try {
    const venue = await resolveVenueForTenant(tenantId, venueId, reply);
    if (!venue) return;
    await ensureEmployeeCategories(prisma, tenantId, venueId);
    const items = await prisma.employeeCategory.findMany({
      where: { tenantId, venueId },
      select: { id: true, name: true, isSystem: true },
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    });
    return { items };
  } catch (err) {
    if (handleUuidPrismaError(err, reply, ['venueId', 'tenantId'])) {
      return;
    }
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
};

const getEmployeeStatsHandler = async (request: any, reply: any) => {
  if (!(await requireAdmin(request, reply))) return;
  const parsed = employeeStatsSchema.safeParse(request.query);
  if (!parsed.success) {
    return reply.status(400).send({ error: 'invalid-query', issues: parsed.error.flatten() });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsed.data, reply);
  if (!tenantId) return;
  const { venueId } = parsed.data;
  try {
    const venue = await resolveVenueForTenant(tenantId, venueId, reply);
    if (!venue) return;
    await ensureEmployeeCategories(prisma, tenantId, venueId);
    const [total, active, inactive, categoriesCount] = await Promise.all([
      prisma.employee.count({ where: { tenantId, venueId } }),
      prisma.employee.count({ where: { tenantId, venueId, isActive: true } }),
      prisma.employee.count({ where: { tenantId, venueId, isActive: false } }),
      prisma.employeeCategory.count({ where: { tenantId, venueId } }),
    ]);
    return {
      total,
      active,
      inactive,
      categoriesCount,
    };
  } catch (err) {
    if (handleUuidPrismaError(err, reply, ['venueId', 'tenantId'])) {
      return;
    }
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
};

const createEmployeeCategoryHandler = async (request: any, reply: any) => {
  if (!(await requireAdmin(request, reply))) return;
  const parsed = employeeCategoryCreateSchema.safeParse(request.body);
  if (!parsed.success) {
    return reply.status(400).send({ error: 'invalid-payload', issues: parsed.error.flatten() });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsed.data, reply);
  if (!tenantId) return;
  const { venueId, name } = parsed.data;
  try {
    const venue = await resolveVenueForTenant(tenantId, venueId, reply);
    if (!venue) return;
    await ensureEmployeeCategories(prisma, tenantId, venueId);
    // TODO(employees): enforce case-insensitive uniqueness for category names in DB/CI.
    const category = await prisma.employeeCategory.create({
      data: {
        tenantId,
        venueId,
        name: name.trim(),
        isSystem: false,
      },
      select: { id: true, name: true, isSystem: true },
    });
    return { item: category };
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return reply.status(409).send({ error: 'EMPLOYEE_CATEGORY_EXISTS' });
    }
    if (handleUuidPrismaError(err, reply, ['venueId', 'tenantId'])) {
      return;
    }
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
};

const createEmployeeHandler = async (request: any, reply: any) => {
  if (!(await requireAdmin(request, reply))) return;
  const parsed = employeeCreateSchema.safeParse(request.body);
  if (!parsed.success) {
    return reply.status(400).send({ error: 'invalid-payload', issues: parsed.error.flatten() });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsed.data, reply);
  if (!tenantId) return;
  const {
    venueId,
    categoryId,
    fullName,
    phone,
    positionTitle,
    compensation,
  } = parsed.data;
  try {
    const venue = await resolveVenueForTenant(tenantId, venueId, reply);
    if (!venue) return;
    const category = await prisma.employeeCategory.findFirst({
      where: { id: categoryId, tenantId, venueId },
      select: { id: true, name: true },
    });
    if (!category) {
      return reply.status(404).send({ error: 'EMPLOYEE_CATEGORY_NOT_FOUND' });
    }
    const trimmedPosition = positionTitle?.trim();
    const note = compensation?.note?.trim();
    const employee = await prisma.employee.create({
      data: {
        tenantId,
        venueId,
        categoryId,
        fullName: fullName.trim(),
        phone: phone.trim(),
        ...(trimmedPosition ? { positionTitle: trimmedPosition } : {}),
        ...(compensation
          ? {
              compensation: {
                create: {
                  salaryType: compensation.salaryType,
                  baseAmount: compensation.baseAmount,
                  ...(note ? { note } : {}),
                },
              },
            }
          : {}),
      },
      select: {
        id: true,
        fullName: true,
        phone: true,
        positionTitle: true,
        isActive: true,
        categoryId: true,
        createdAt: true,
        updatedAt: true,
        category: { select: { name: true } },
      },
    });
    return {
      item: {
        ...employee,
        categoryName: employee.category?.name ?? '',
      },
    };
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return reply.status(409).send({ error: 'EMPLOYEE_PHONE_EXISTS' });
    }
    if (handleUuidPrismaError(err, reply, ['venueId', 'tenantId', 'categoryId'])) {
      return;
    }
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
};

const updateEmployeeHandler = async (request: any, reply: any) => {
  if (!(await requireAdmin(request, reply))) return;
  const paramsSchema = z.object({ id: uuid });
  const parsedParams = paramsSchema.safeParse(request.params);
  if (!parsedParams.success) {
    return reply.status(400).send({ error: 'invalid-params', issues: parsedParams.error.flatten() });
  }
  const parsedQuery = employeeScopeSchema.safeParse(request.query);
  if (!parsedQuery.success) {
    return reply.status(400).send({ error: 'invalid-query', issues: parsedQuery.error.flatten() });
  }
  const parsedBody = employeeUpdateSchema.safeParse(request.body);
  if (!parsedBody.success) {
    return reply.status(400).send({ error: 'invalid-payload', issues: parsedBody.error.flatten() });
  }
  if (Object.keys(parsedBody.data).length === 0) {
    return reply.status(400).send({ error: 'invalid-payload', issues: { formErrors: ['Empty payload'] } });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsedQuery.data, reply);
  if (!tenantId) return;
  const { venueId } = parsedQuery.data;
  try {
    const venue = await resolveVenueForTenant(tenantId, venueId, reply);
    if (!venue) return;
    const employee = await prisma.employee.findFirst({
      where: { id: parsedParams.data.id, tenantId, venueId },
      select: { id: true },
    });
    if (!employee) {
      return reply.status(404).send({ error: 'EMPLOYEE_NOT_FOUND' });
    }
    if (parsedBody.data.categoryId) {
      const category = await prisma.employeeCategory.findFirst({
        where: { id: parsedBody.data.categoryId, tenantId, venueId },
        select: { id: true },
      });
      if (!category) {
        return reply.status(404).send({ error: 'EMPLOYEE_CATEGORY_NOT_FOUND' });
      }
    }
    const updateData: Record<string, unknown> = {};
    if (parsedBody.data.fullName) {
      updateData.fullName = parsedBody.data.fullName.trim();
    }
    if (parsedBody.data.phone) {
      updateData.phone = parsedBody.data.phone.trim();
    }
    if (parsedBody.data.categoryId) {
      updateData.categoryId = parsedBody.data.categoryId;
    }
    if (typeof parsedBody.data.isActive === 'boolean') {
      updateData.isActive = parsedBody.data.isActive;
    }
    if (typeof parsedBody.data.positionTitle === 'string') {
      const trimmed = parsedBody.data.positionTitle.trim();
      updateData.positionTitle = trimmed ? trimmed : null;
    }
    const comp = parsedBody.data.compensation;
    const compNote = comp?.note?.trim();
    const compensationPayload = comp
      ? {
          upsert: {
            create: {
              salaryType: comp.salaryType,
              baseAmount: comp.baseAmount,
              ...(compNote ? { note: compNote } : {}),
            },
            update: {
              salaryType: comp.salaryType,
              baseAmount: comp.baseAmount,
              ...(compNote ? { note: compNote } : {}),
            },
          },
        }
      : undefined;
    const updated = await prisma.employee.update({
      where: { id: employee.id },
      data: {
        ...updateData,
        ...(compensationPayload ? { compensation: compensationPayload } : {}),
      },
      select: {
        id: true,
        fullName: true,
        phone: true,
        positionTitle: true,
        isActive: true,
        categoryId: true,
        createdAt: true,
        updatedAt: true,
        category: { select: { name: true } },
      },
    });
    return {
      item: {
        ...updated,
        categoryName: updated.category?.name ?? '',
      },
    };
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return reply.status(409).send({ error: 'EMPLOYEE_PHONE_EXISTS' });
    }
    if (handleUuidPrismaError(err, reply, ['venueId', 'tenantId', 'categoryId'])) {
      return;
    }
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
};

const deleteEmployeeHandler = async (request: any, reply: any) => {
  if (!(await requireAdmin(request, reply))) return;
  const paramsSchema = z.object({ id: uuid });
  const parsedParams = paramsSchema.safeParse(request.params);
  if (!parsedParams.success) {
    return reply.status(400).send({ error: 'invalid-params', issues: parsedParams.error.flatten() });
  }
  const parsedQuery = employeeScopeSchema.safeParse(request.query);
  if (!parsedQuery.success) {
    return reply.status(400).send({ error: 'invalid-query', issues: parsedQuery.error.flatten() });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsedQuery.data, reply);
  if (!tenantId) return;
  const { venueId } = parsedQuery.data;
  try {
    const venue = await resolveVenueForTenant(tenantId, venueId, reply);
    if (!venue) return;
    const employee = await prisma.employee.findFirst({
      where: { id: parsedParams.data.id, tenantId, venueId },
      select: { id: true },
    });
    if (!employee) {
      return reply.status(404).send({ error: 'EMPLOYEE_NOT_FOUND' });
    }
    await prisma.employee.update({
      where: { id: employee.id },
      data: { isActive: false },
    });
    return { ok: true };
  } catch (err) {
    if (handleUuidPrismaError(err, reply, ['venueId', 'tenantId'])) {
      return;
    }
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
};

const uploadMenuImageHandler = async (request: any, reply: any) => {
  const sendReply = (status: number, payload: Record<string, unknown>) => {
    console.log('UPLOAD_TRACE', {
      step: 'sending reply',
      requestId: request.id,
      status,
      payload,
    });
    if (reply.sent) {
      return reply;
    }
    return reply.status(status).send(payload);
  };
  let filePart: any = null;
  let uploadTimer: NodeJS.Timeout | null = null;
  let uploadTimedOut = false;
  try {
    const query = (request.query ?? {}) as Record<string, unknown>;
    console.log('UPLOAD_TRACE', {
      step: 'entry',
      requestId: request.id,
      method: request.method,
      url: request.url,
      query: {
        tenantCode: query.tenantCode,
        venueId: query.venueId,
      },
      contentType: request.headers['content-type'],
      contentLength: request.headers['content-length'],
    });

    if (!(await requireAdmin(request, reply))) {
      console.log('UPLOAD_TRACE', {
        step: 'sending reply',
        requestId: request.id,
        status: reply.statusCode,
        payload: { error: 'unauthorized' },
      });
      return;
    }
    const parsedQuery = menuUploadQuerySchema.safeParse(request.query);
    if (!parsedQuery.success) {
      return sendReply(400, {
        error: 'invalid-query',
        issues: parsedQuery.error.flatten(),
      });
    }

    filePart = await request.file();
    console.log('UPLOAD_TRACE', {
      step: 'file received',
      requestId: request.id,
      filename: filePart?.filename,
      mimetype: filePart?.mimetype,
      encoding: filePart?.encoding,
      bytes: filePart?.file?.bytesRead,
    });
    if (!filePart) {
      return sendReply(400, { error: 'FILE_REQUIRED' });
    }

    const fields = filePart.fields ?? {};
    const getFieldValue = (value: unknown) => {
      if (!value) return undefined;
      if (Array.isArray(value)) {
        return getFieldValue(value[0]);
      }
      if (typeof value === 'string') {
        return value;
      }
      if (typeof value === 'object' && value && 'value' in value) {
        return String((value as { value?: unknown }).value ?? '');
      }
      return undefined;
    };
    const fieldValues = {
      venueId: getFieldValue((fields as Record<string, unknown>).venueId),
      tenantId: getFieldValue((fields as Record<string, unknown>).tenantId),
      tenantCode: getFieldValue((fields as Record<string, unknown>).tenantCode),
    };

    const tenantSource = {
      tenantId: parsedQuery.data.tenantId ?? fieldValues.tenantId,
      tenantCode: parsedQuery.data.tenantCode ?? fieldValues.tenantCode,
    };
    const venueId = parsedQuery.data.venueId ?? fieldValues.venueId;
    if (!tenantSource.tenantId && !tenantSource.tenantCode) {
      return sendReply(400, { error: 'TENANT_REQUIRED' });
    }
    if (!venueId) {
      return sendReply(400, { error: 'VENUE_REQUIRED' });
    }

    const venueIdParse = uuid.safeParse(venueId);
    if (!venueIdParse.success) {
      return sendReply(400, {
        error: 'invalid-query',
        issues: venueIdParse.error.flatten(),
      });
    }
    const tenantId = await resolveTenantIdFromQueryOrThrow(tenantSource, reply);
    if (!tenantId) return;
    const venue = await resolveVenueForTenant(tenantId, venueIdParse.data, reply);
    if (!venue) return;

    const allowedTypes: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
    };
    const extension = allowedTypes[filePart.mimetype];
    if (!extension) {
      return sendReply(400, { error: 'UNSUPPORTED_FILE_TYPE' });
    }
    const filename = `${randomUUID()}.${extension}`;
    const key = path.posix.join('menu-items', filename);
    console.log('UPLOAD_TRACE', {
      step: 'starting s3 upload',
      requestId: request.id,
      key,
      bucket: process.env.S3_BUCKET,
    });

    uploadTimer = setTimeout(() => {
      uploadTimedOut = true;
      console.error('UPLOAD_TRACE error', {
        step: 'timeout',
        requestId: request.id,
        timeoutMs: 60000,
      });
      if (filePart?.file?.destroy) {
        filePart.file.destroy(new Error('UPLOAD_TIMEOUT'));
      }
    }, 60000);

    const url = await uploadObjectToS3({
      key,
      body: filePart.file,
      contentType: filePart.mimetype,
    });
    console.log('UPLOAD_TRACE', {
      step: 's3 upload done',
      requestId: request.id,
      key,
    });
    const payload = { key, url };
    return sendReply(200, payload);
  } catch (err) {
    console.error(
      'UPLOAD_TRACE error',
      {
        step: uploadTimedOut ? 'timeout' : 'handler',
        requestId: request.id,
      },
      err
    );
    if (!reply.sent) {
      return sendReply(500, { error: 'UPLOAD_FAILED' });
    }
    return;
  } finally {
    if (uploadTimer) {
      clearTimeout(uploadTimer);
    }
    if (filePart?.file && !filePart.file.readableEnded) {
      filePart.file.resume();
    }
  }
};

app.get('/rooms', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, listRoomsHandler);
app.post('/rooms', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, createRoomHandler);
app.patch('/rooms/:id', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, updateRoomHandler);
app.delete('/rooms/:id', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, deleteRoomHandler);

app.get('/admin/rooms', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, listRoomsHandler);
app.post('/admin/rooms', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, createRoomHandler);
app.patch('/admin/rooms/:id', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, updateRoomHandler);
app.delete('/admin/rooms/:id', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, deleteRoomHandler);

app.get('/admin/menu/categories', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, listMenuCategoriesHandler);
app.post('/admin/menu/categories', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, createMenuCategoryHandler);
app.patch('/admin/menu/categories/:id', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, updateMenuCategoryHandler);
app.delete('/admin/menu/categories/:id', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, deleteMenuCategoryHandler);

app.get('/admin/menu/items', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, listMenuItemsHandler);
app.post('/admin/menu/items', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, createMenuItemHandler);
app.patch('/admin/menu/items/:id', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, updateMenuItemHandler);
app.delete('/admin/menu/items/:id', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, deleteMenuItemHandler);

app.get('/admin/employee-categories', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, listEmployeeCategoriesHandler);
app.post('/admin/employee-categories', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, createEmployeeCategoryHandler);
app.get('/admin/employees/stats', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, getEmployeeStatsHandler);
app.get('/admin/employees', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, listEmployeesHandler);
app.post('/admin/employees', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, createEmployeeHandler);
app.patch('/admin/employees/:id', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, updateEmployeeHandler);
app.delete('/admin/employees/:id', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, deleteEmployeeHandler);

app.post('/admin/uploads', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, uploadMenuImageHandler);

app.post('/admin/orders/create', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
  if (!(await requireAdmin(request, reply))) return;
  const schema = z.object({
    tenantId: optionalUuid,
    tenantCode: z.string().min(1).optional(),
    venueId: uuid,
    roomId: nullableOptionalUuid,
    note: z.string().min(1).max(500).optional(),
  });
  const parsed = schema.safeParse(request.body);
  if (!parsed.success) {
    return reply.status(400).send({ error: 'invalid-payload', issues: parsed.error.flatten() });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsed.data, reply);
  if (!tenantId) return;
  const { venueId, roomId, note } = parsed.data;
  const venue = await prisma.venue.findFirst({
    where: { id: venueId, tenantId },
    select: { id: true },
  });
  if (!venue) {
    return reply.status(404).send({ error: 'VENUE_NOT_FOUND' });
  }
  if (roomId) {
    const room = await prisma.room.findFirst({
      where: { id: roomId, venueId },
      select: { id: true },
    });
    if (!room) {
      return reply.status(404).send({ error: 'ROOM_NOT_FOUND' });
    }
  }
  try {
    let orderId = '';
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        orderId = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
          const { publicNo } = await allocatePublicNoTx(
            tx,
            tenantId,
            venueId,
            new Date()
          );
          const order = await tx.order.create({
            data: {
              tenantId,
              venueId,
              roomId: roomId ?? null,
              status: 'PLACED',
              totalAmount: 0,
              publicNo,
            },
          });
          await tx.orderEvent.create({
            data: {
              orderId: order.id,
              tenantId,
              venueId,
              type: 'ORDER_CREATED',
              actorType: 'admin',
              actorId: null,
              payload: note ? { note, publicNo } : { publicNo },
            },
          });
          await updateOrderSnapshot(tx, order.id, { publicNo });
          return order.id;
        });
        break;
      } catch (err) {
        if (!isUniqueConstraintError(err) || attempt === 2) {
          throw err;
        }
      }
    }
    if (!orderId) {
      throw new Error('Failed to allocate public order number');
    }
    return { orderId };
  } catch (err) {
    if (handleUuidPrismaError(err, reply, ['venueId', 'roomId', 'tenantId'])) {
      return;
    }
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
});

app.post('/admin/orders/add-item', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
  if (!(await requireAdmin(request, reply))) return;
  const schema = z.object({
    tenantId: optionalUuid,
    tenantCode: z.string().min(1).optional(),
    orderId: uuid,
    venueId: optionalUuid,
    name: z.string().min(1),
    qty: z.number().int().positive(),
    unitPrice: z.number().int().nonnegative(),
  });
  const parsed = schema.safeParse(request.body);
  if (!parsed.success) {
    return reply.status(400).send({ error: 'invalid-payload', issues: parsed.error.flatten() });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsed.data, reply);
  if (!tenantId) return;
  const { orderId, venueId, name, qty, unitPrice } = parsed.data;
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, tenantId: true, venueId: true },
  });
  if (!order) {
    return reply.status(404).send({ error: 'ORDER_NOT_FOUND' });
  }
  if (order.tenantId !== tenantId) {
    return reply.status(403).send({ error: 'ORDER_FORBIDDEN' });
  }
  if (venueId && order.venueId !== venueId) {
    return reply.status(403).send({ error: 'ORDER_FORBIDDEN' });
  }
  const lineTotal = qty * unitPrice;
  try {
    await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.orderItem.create({
        data: {
          orderId,
          name,
          qty,
          unitPrice,
          lineTotal,
        },
      });
      await tx.orderEvent.create({
        data: {
          orderId,
          tenantId,
          venueId: order.venueId,
          type: 'ITEM_ADDED',
          actorType: 'admin',
          actorId: null,
          payload: {
            name,
            qty,
            unitPrice,
            lineTotal,
          },
        },
      });
      await updateOrderSnapshot(tx, orderId);
    });
    return { ok: true };
  } catch (err) {
    if (handleUuidPrismaError(err, reply, ['orderId', 'venueId', 'tenantId'])) {
      return;
    }
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
});

app.post('/admin/orders/set-status', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
  if (!(await requireAdmin(request, reply))) return;
  const schema = z.object({
    tenantId: optionalUuid,
    tenantCode: z.string().min(1).optional(),
    orderId: uuid,
    venueId: optionalUuid,
    status: z.enum(['DRAFT', 'PLACED', 'ACCEPTED', 'COMPLETED', 'CANCELLED']),
  });
  const parsed = schema.safeParse(request.body);
  if (!parsed.success) {
    return reply.status(400).send({ error: 'invalid-payload', issues: parsed.error.flatten() });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsed.data, reply);
  if (!tenantId) return;
  const { orderId, venueId, status } = parsed.data;
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, tenantId: true, venueId: true },
  });
  if (!order) {
    return reply.status(404).send({ error: 'ORDER_NOT_FOUND' });
  }
  if (order.tenantId !== tenantId) {
    return reply.status(403).send({ error: 'ORDER_FORBIDDEN' });
  }
  if (venueId && order.venueId !== venueId) {
    return reply.status(403).send({ error: 'ORDER_FORBIDDEN' });
  }
  try {
    await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.order.update({
        where: { id: orderId },
        data: { status },
      });
      await tx.orderEvent.create({
        data: {
          orderId,
          tenantId,
          venueId: order.venueId,
          type: status === 'CANCELLED' ? 'ORDER_CANCELLED' : 'STATUS_CHANGED',
          actorType: 'admin',
          actorId: null,
          payload: { status },
        },
      });
      await updateOrderSnapshot(tx, orderId);
    });
    return { ok: true };
  } catch (err) {
    if (handleUuidPrismaError(err, reply, ['orderId', 'venueId', 'tenantId'])) {
      return;
    }
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
});

app.get('/admin/orders', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
  if (!(await requireAdmin(request, reply))) return;
  const schema = z.object({
    tenantId: z.string().min(1).optional(),
    tenantCode: z.string().min(1).optional(),
    venueId: z.string().min(1).optional()
  });
  const parsed = schema.safeParse(request.query);
  if (!parsed.success) {
    return reply.status(400).send({ error: 'invalid-query', issues: parsed.error.flatten() });
  }
  const { venueId } = parsed.data;
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsed.data, reply);
  if (!tenantId) return;
  const where = venueId ? { tenantId, venueId } : { tenantId };
  try {
    const snapshots = await prisma.orderSnapshot.findMany({
      where,
      select: {
        id: true,
        orderId: true,
        publicNo: true,
        tenantId: true,
        venueId: true,
        venueName: true,
        nodeId: true,
        roomId: true,
        roomName: true,
        status: true,
        totalPrice: true,
        completedAt: true,
        createdAt: true
      },
      orderBy: { completedAt: 'desc' },
      take: 100
    });
    const orders = snapshots.map((snapshot) => ({
      orderId: snapshot.orderId ?? snapshot.id,
      publicNo: snapshot.publicNo,
      status: snapshot.status,
      total: snapshot.totalPrice,
      createdAt: snapshot.createdAt,
      roomId: snapshot.roomId,
      roomName: snapshot.roomName,
      venueId: snapshot.venueId,
      venueName: snapshot.venueName,
      id: snapshot.id,
      tenantId: snapshot.tenantId,
      nodeId: snapshot.nodeId,
      totalPrice: snapshot.totalPrice,
      completedAt: snapshot.completedAt,
    }));
    return { orders };
  } catch (err) {
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
});

app.get('/admin/diagnostics', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
  if (!(await requireAdmin(request, reply))) return;
  try {
    await prisma.$queryRaw`SELECT 1`;
    const [tenants, venues, rooms, nodes, orderSnapshots] = await Promise.all([
      prisma.tenant.count(),
      prisma.venue.count(),
      prisma.room.count(),
      prisma.node.count(),
      prisma.orderSnapshot.count(),
    ]);
    return {
      ok: true,
      db: { ok: true },
      counts: { tenants, venues, rooms, nodes, orderSnapshots },
      server: { uptimeSeconds: process.uptime(), nowISO: new Date().toISOString() },
    };
  } catch (err) {
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
});

app.get('/admin/dashboard', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
  if (!(await requireAdmin(request, reply))) return;
  const schema = z.object({
    tenantId: optionalUuid,
    tenantCode: z.string().min(1).optional(),
  });
  const parsed = schema.safeParse(request.query);
  if (!parsed.success) {
    return reply.status(400).send({ error: 'invalid-query', issues: parsed.error.flatten() });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsed.data, reply);
  if (!tenantId) return;
  try {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    const [activeCount, todayAggregate, recentSnapshots] = await Promise.all([
      prisma.orderSnapshot.count({
        where: {
          tenantId,
          status: { in: ['DRAFT', 'PLACED', 'ACCEPTED'] },
        },
      }),
      prisma.orderSnapshot.aggregate({
        where: {
          tenantId,
          status: 'COMPLETED',
          completedAt: { gte: startOfDay, lte: endOfDay },
        },
        _count: { _all: true },
        _sum: { totalPrice: true },
      }),
      prisma.orderSnapshot.findMany({
        where: { tenantId },
        select: {
          publicNo: true,
          status: true,
          totalPrice: true,
          roomName: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
    ]);

    const todayCompletedCount = todayAggregate._count._all;
    const todayRevenue = todayAggregate._sum.totalPrice ?? 0;
    const recentOrders = recentSnapshots.map((snapshot) => ({
      publicNo: snapshot.publicNo,
      status: snapshot.status,
      total: snapshot.totalPrice,
      roomName: snapshot.roomName,
      createdAt: snapshot.createdAt,
    }));

    return {
      kpi: {
        activeCount,
        todayCompletedCount,
        todayRevenue,
      },
      recentOrders,
    };
  } catch (err) {
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
});

app.get('/admin/settings', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
  if (!(await requireAdmin(request, reply))) return;
  const schema = z.object({
    tenantId: z.string().min(1).optional(),
    tenantCode: z.string().min(1).optional(),
  });
  const parsed = schema.safeParse(request.query);
  if (!parsed.success) {
    return reply.status(400).send({ error: 'invalid-query', issues: parsed.error.flatten() });
  }
  const tenantId = await resolveTenantIdFromQueryOrThrow(parsed.data, reply);
  if (!tenantId) return;
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, code: true, name: true },
    });
    if (!tenant) {
      return reply.status(404).send({ error: 'TENANT_NOT_FOUND' });
    }
    const venues = await prisma.venue.findMany({
      where: { tenantId },
      select: { id: true, name: true, createdAt: true, tenantId: true },
      orderBy: { createdAt: 'asc' },
    });
    const venueIds = venues.map((venue) => venue.id);
    const [rooms, nodes] = await Promise.all([
      prisma.room.findMany({
        where: venueIds.length ? { venueId: { in: venueIds } } : undefined,
        select: {
          id: true,
          name: true,
          seatCount: true,
          publicCode: true,
          venueId: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.node.findMany({
        where: venueIds.length ? { venueId: { in: venueIds } } : undefined,
        select: { id: true, name: true, venueId: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    return { tenant, venues, rooms, nodes };
  } catch (err) {
    if (process.env.NODE_ENV !== 'production') {
      console.error(err);
    }
    request.log.error(err);
    return reply.status(500).send({ error: 'internal-error' });
  }
});

const start = async () => {
  logStartupConfig();
  await app.listen({ port: 3000, host: '0.0.0.0' });
  console.log('Cloud API started on http://localhost:3000');
};

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
