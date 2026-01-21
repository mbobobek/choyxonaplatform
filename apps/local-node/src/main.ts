import fastify, { FastifyRequest } from 'fastify';
import fastifyStatic from '@fastify/static';
import fastifyCookie from '@fastify/cookie';
import fastifyFormbody from '@fastify/formbody';
import fastifyJwt from '@fastify/jwt';
import { networkInterfaces } from 'os';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { Server as IOServer } from 'socket.io';
import type { Socket, DisconnectReason } from 'socket.io';
import { pushOrderToCloud } from './lib/cloudSync.js';
import { enqueue, flushQueue } from './lib/syncQueue.js';

const PORT = Number(process.env.PORT ?? 4000);
const HOST = process.env.HOST ?? '0.0.0.0';
const JWT_SECRET = process.env.JWT_SECRET ?? 'local-secret';
const CLOUD_API_URL = process.env.CLOUD_API_URL;
const TENANT_ID = process.env.TENANT_ID;
const VENUE_ID = process.env.VENUE_ID;
const NODE_ID = process.env.NODE_ID;
const QUEUE_FLUSH_INTERVAL_MS = 10_000;

const app = fastify();
const io = new IOServer(app.server, { cors: { origin: '*' } });

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const publicDir = join(__dirname, '..', 'public');

type Role = 'owner' | 'cashier' | 'headwaiter' | 'waiter' | 'kitchen';
type OrderStatus = 'new' | 'accepted' | 'completed';

type Order = {
  orderId: string;
  tableId: string;
  items: { name: string; qty: number }[];
  status: OrderStatus;
  createdAt: string;
};

type Room = {
  tableId: string;
  token: string;
  createdAt: string;
};

type StaffAuth = { staffId: string; role: Role; token: string };
type TableJoinPayload = { tableId: string; token: string };
type OrderCreatePayload = { items: { name: string; qty: number }[] };
type StaffJoinPayload = { staffId: string; pin: string };
type OrderIdPayload = { orderId: string };

const staffPins = new Map<string, { role: Role }>([
  ['1111', { role: 'waiter' }],
  ['2222', { role: 'kitchen' }],
  ['9999', { role: 'owner' }]
]);

const rooms = new Map<string, Room>([
  ['T1', { tableId: 'T1', token: 'token-111', createdAt: new Date().toISOString() }],
  ['T2', { tableId: 'T2', token: 'token-222', createdAt: new Date().toISOString() }],
  ['Room-3', { tableId: 'Room-3', token: 'room3-token', createdAt: new Date().toISOString() }]
]);

const tableSockets = new Map<string, string>();
const staffSockets = new Map<string, StaffAuth>();
const orders = new Map<string, Order>();

const ADMIN_PIN = '0000';

const isAdmin = (request: FastifyRequest) => {
  const token = request.cookies?.admin_token;
  if (!token) return false;
  try {
    const payload = app.jwt.verify<{ role?: string }>(token);
    return payload?.role === 'admin';
  } catch {
    return false;
  }
};

const canSeeOrders = (role: Role) => role === 'owner' || role === 'cashier' || role === 'headwaiter' || role === 'waiter' || role === 'kitchen';
const canAcceptOrder = (role: Role) => role === 'owner' || role === 'cashier' || role === 'headwaiter' || role === 'waiter';
const canCompleteOrder = (role: Role) => role === 'owner' || role === 'cashier' || role === 'headwaiter' || role === 'waiter';

const getOnlineStats = () => ({
  onlineTables: tableSockets.size,
  onlineStaff: staffSockets.size,
  tables: [...new Set(tableSockets.values())],
  staff: [...new Set([...staffSockets.values()].map((s) => s.staffId))],
  rooms: [...rooms.values()],
  orders: [...orders.values()]
});

await app.register(fastifyStatic, { root: publicDir, prefix: '/public/' });
await app.register(fastifyCookie);
await app.register(fastifyFormbody);
await app.register(fastifyJwt, {
  secret: JWT_SECRET,
  cookie: { cookieName: 'admin_token', signed: false }
});

app.get('/health', async () => ({ status: 'ok' }));
app.get('/test', async (_request, reply) => reply.sendFile('test.html'));
app.get('/admin', async (_request, reply) => reply.sendFile('admin.html'));
app.get('/staff', async (_request, reply) => reply.sendFile('staff.html'));
app.get('/table', async (_request, reply) => reply.sendFile('table.html'));

app.post('/admin/login', async (request, reply) => {
  const { pin } = request.body as { pin?: string };
  if (pin !== ADMIN_PIN) {
    return reply.status(401).send({ error: 'invalid-pin' });
  }
  const token = app.jwt.sign({ role: 'admin' as const });
  reply.setCookie('admin_token', token, { path: '/', sameSite: 'lax', httpOnly: true });
  return { ok: true };
});

app.get('/admin/rooms/list', async (request, reply) => {
  if (!isAdmin(request)) {
    return reply.status(401).send({ error: 'unauthorized' });
  }
  return { rooms: [...rooms.values()] };
});

app.post('/admin/rooms', async (request, reply) => {
  if (!isAdmin(request)) {
    return reply.status(401).send({ error: 'unauthorized' });
  }
  const { tableId } = request.body as { tableId?: string };
  if (!tableId) {
    return reply.status(400).send({ error: 'tableId-required' });
  }
  const token = `${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36)}`;
  const room: Room = { tableId, token, createdAt: new Date().toISOString() };
  rooms.set(tableId, room);
  return { room };
});

app.get('/debug/online', async () => getOnlineStats());

const tableNs = io.of('/table');
const staffNs = io.of('/staff');

tableNs.on('connection', (socket: Socket) => {
  socket.on('table:join', ({ tableId, token }: TableJoinPayload) => {
    const room = rooms.get(tableId);
    if (!room || room.token !== token) {
      socket.emit('auth:error', { reason: 'invalid-table-token' });
      return;
    }
    tableSockets.set(socket.id, tableId);
    socket.data.tableId = tableId;
    socket.emit('table:joined', { tableId });
  });

  socket.on('order:create', ({ items }: OrderCreatePayload) => {
    const tableId = socket.data.tableId as string | undefined;
    if (!tableId) {
      socket.emit('auth:error', { reason: 'invalid-table-token' });
      return;
    }
    const orderId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const order: Order = {
      orderId,
      tableId,
      items: items ?? [],
      status: 'new',
      createdAt: new Date().toISOString()
    };
    orders.set(orderId, order);
    staffSockets.forEach((auth) => {
      if (canSeeOrders(auth.role)) {
        staffNs.to([...staffSockets.entries()].find(([id, v]) => v === auth)?.[0] ?? '').emit('order:new', order);
      }
    });
    socket.emit('order:ack', { orderId, status: order.status });
  });

  socket.on('call:waiter', () => {
    const tableId = socket.data.tableId as string | undefined;
    if (!tableId) {
      socket.emit('auth:error', { reason: 'invalid-table-token' });
      return;
    }
    const at = new Date().toISOString();
    staffNs.emit('call:waiter', { tableId, at });
    socket.emit('call:ack', { ok: true, at });
  });

  socket.on('disconnect', () => {
    tableSockets.delete(socket.id);
  });
});

staffNs.on('connection', (socket: Socket) => {
  socket.on('staff:join', ({ staffId, pin }: StaffJoinPayload) => {
    const pinData = staffPins.get(pin);
    if (!pinData) {
      socket.emit('auth:error', { reason: 'invalid-staff-pin' });
      return;
    }
    const token = app.jwt.sign({ staffId, role: pinData.role });
    const auth: StaffAuth = { staffId, role: pinData.role, token };
    staffSockets.set(socket.id, auth);
    socket.data.staffAuth = auth;
    socket.emit('staff:joined', { staffId, role: pinData.role, token });
  });

  socket.on('order:accept', ({ orderId }: OrderIdPayload) => {
    const auth = socket.data.staffAuth as StaffAuth | undefined;
    if (!auth) {
      socket.emit('auth:error', { reason: 'invalid-staff-token' });
      return;
    }
    let payload: { staffId?: string; role?: Role };
    try {
      payload = app.jwt.verify<{ staffId?: string; role?: Role }>(auth.token);
    } catch {
      socket.emit('auth:error', { reason: 'invalid-staff-token' });
      return;
    }
    if (!payload?.staffId || !payload?.role) {
      socket.emit('auth:error', { reason: 'invalid-staff-token' });
      return;
    }
    if (!canAcceptOrder(payload.role)) {
      socket.emit('auth:error', { reason: 'forbidden' });
      return;
    }
    const order = orders.get(orderId);
    if (!order) return;
    if (order.status !== 'new') return;
    order.status = 'accepted';
    staffSockets.forEach((staff) => {
      if (canSeeOrders(staff.role)) {
        staffNs.to([...staffSockets.entries()].find(([id, v]) => v === staff)?.[0] ?? '').emit('order:updated', order);
      }
    });
    tableNs.emit('order:updated', order);
  });

  socket.on('order:complete', ({ orderId }: OrderIdPayload) => {
    const auth = socket.data.staffAuth as StaffAuth | undefined;
    if (!auth) {
      socket.emit('auth:error', { reason: 'invalid-staff-token' });
      return;
    }
    let payload: { staffId?: string; role?: Role };
    try {
      payload = app.jwt.verify<{ staffId?: string; role?: Role }>(auth.token);
    } catch {
      socket.emit('auth:error', { reason: 'invalid-staff-token' });
      return;
    }
    if (!payload?.staffId || !payload?.role) {
      socket.emit('auth:error', { reason: 'invalid-staff-token' });
      return;
    }
    if (!canCompleteOrder(payload.role)) {
      socket.emit('auth:error', { reason: 'forbidden' });
      return;
    }
    const order = orders.get(orderId);
    if (!order) return;
    if (order.status !== 'accepted') return;
    order.status = 'completed';
    staffSockets.forEach((staff) => {
      if (canSeeOrders(staff.role)) {
        staffNs.to([...staffSockets.entries()].find(([id, v]) => v === staff)?.[0] ?? '').emit('order:updated', order);
      }
    });
    tableNs.emit('order:updated', order);
    if (CLOUD_API_URL && TENANT_ID && VENUE_ID && NODE_ID) {
      const totalPrice = (order as any).totalPrice ?? 0;
      pushOrderToCloud({
        tenantId: TENANT_ID,
        venueId: VENUE_ID,
        nodeId: NODE_ID,
        roomId: order.tableId,
        items: order.items,
        totalPrice,
        completedAt: new Date().toISOString()
      })
        .catch((err: unknown) => {
          console.error('cloud-sync-order-failed', err);
          enqueue({
            tenantId: TENANT_ID,
            venueId: VENUE_ID,
            nodeId: NODE_ID,
            roomId: order.tableId,
            items: order.items,
            totalPrice,
            completedAt: new Date().toISOString()
          });
          console.error('order queued for retry');
        });
    }
  });

  socket.on('disconnect', (reason: DisconnectReason) => {
    staffSockets.delete(socket.id);
  });
});

const start = async () => {
  await app.listen({ port: PORT, host: HOST });

  const localIp =
    Object.values(networkInterfaces())
      .flat()
      .find((i) => i?.family === 'IPv4' && !i.internal)?.address ?? '127.0.0.1';

  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('Local Node running');
  console.log('Security: v3.2 enabled');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`Admin panel: http://localhost:${PORT}/admin`);
  console.log(`Staff panel: http://localhost:${PORT}/staff`);
  console.log(`Test page:   http://localhost:${PORT}/test`);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('LAN access:');
  console.log(`http://${localIp}:${PORT}/admin`);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
};

start().catch((err) => {
  console.error(err);
  process.exit(1);
});

setInterval(() => {
  flushQueue().catch((err) => console.error('sync-queue interval flush failed', err));
}, QUEUE_FLUSH_INTERVAL_MS);

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { staffId?: string; role?: Role | 'admin' };
  }
}
