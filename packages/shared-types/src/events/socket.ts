import type { Order } from '../domain/index.js';
import type { StaffRole } from '../domain/staff.js';

export type TableToServerEvents = {
  'table:join': { tableId: string; token: string };
  'order:create': { items: { name: string; qty: number }[] };
  'call:waiter': {};
};

export type TableToClientEvents = {
  'table:joined': { tableId: string };
  'order:ack': { orderId: string; status: Order['status'] };
  'call:ack': { ok: boolean; at: string };
  'auth:error': { reason: string };
  'order:updated': Order;
};

export type StaffToServerEvents = {
  'staff:join': { staffId: string; pin: string };
  'order:accept': { orderId: string };
  'order:complete': { orderId: string };
  'order:create'?: never;
  'table:join'?: never;
};

export type StaffToClientEvents = {
  'staff:joined': { staffId: string; role: StaffRole; token: string };
  'order:new': Order;
  'order:updated': Order;
  'auth:error': { reason: string };
  'call:waiter': { tableId: string; at: string };
};
