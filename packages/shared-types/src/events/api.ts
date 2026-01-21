import type { Room } from '../domain/index.js';

export type LoginResponse = { ok: true };
export type RoomsListResponse = { rooms: Room[] };
