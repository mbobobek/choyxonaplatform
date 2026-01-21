import { HttpError, requestJson } from '../../api/http';
import type { Scope } from './scope';
import type { Room, RoomDTO } from './types';

interface RoomsResponse {
  rooms?: RoomDTO[];
  items?: RoomDTO[];
  data?: RoomDTO[];
}

const buildParams = (scope: Scope) => {
  const params = new URLSearchParams();
  if (scope.tenantCode) {
    params.set('tenantCode', scope.tenantCode);
  } else if (scope.tenantId) {
    params.set('tenantId', scope.tenantId);
  }
  if (scope.venueId) {
    params.set('venueId', scope.venueId);
  }
  return params;
};

const withParams = (path: string, scope: Scope) => {
  const query = buildParams(scope).toString();
  return query ? `${path}?${query}` : path;
};

const buildTenantPayload = (scope: Scope) => {
  if (scope.tenantCode) {
    return { tenantCode: scope.tenantCode };
  }
  if (scope.tenantId) {
    return { tenantId: scope.tenantId };
  }
  return {};
};

const normalizeRoomsPayload = (payload: unknown) => {
  if (Array.isArray(payload)) {
    return payload as RoomDTO[];
  }
  if (payload && typeof payload === 'object') {
    const typed = payload as RoomsResponse;
    if (Array.isArray(typed.rooms)) {
      return typed.rooms;
    }
    if (Array.isArray(typed.items)) {
      return typed.items;
    }
    if (Array.isArray(typed.data)) {
      return typed.data;
    }
  }
  return [];
};

const mapRoom = (room: RoomDTO): Room => {
  const rawName = room.name?.trim() ?? '';
  const seatCount = typeof room.seatCount === 'number' ? room.seatCount : null;
  const statusLabel =
    room.status ??
    (room.isActive === true ? 'Faol' : room.isActive === false ? 'Nofaol' : '-');
  return {
    id: room.id,
    name: rawName,
    publicCode: room.publicCode ?? null,
    venueId: room.venueId ?? undefined,
    createdAt: room.createdAt,
    seatCount,
    statusLabel,
  };
};

const normalizeRoomPayload = (payload: unknown): Room | null => {
  if (Array.isArray(payload) && payload.length > 0) {
    return mapRoom(payload[0] as RoomDTO);
  }
  if (payload && typeof payload === 'object') {
    const typed = payload as Record<string, unknown>;
    const candidate =
      typed.room ?? typed.data ?? typed.item ?? (payload as RoomDTO);
    if (candidate && typeof candidate === 'object' && 'id' in candidate) {
      return mapRoom(candidate as RoomDTO);
    }
  }
  return null;
};

const buildFallbackRoom = (name: string, scope: Scope): Room => ({
  id: '',
  name: name.trim(),
  publicCode: null,
  venueId: scope.venueId,
  seatCount: 1,
  statusLabel: '-',
});

const requestWithFallback = async <T,>(
  paths: string[],
  options: RequestInit
) => {
  let lastError: unknown = null;
  for (const path of paths) {
    try {
      return await requestJson<T>(path, options);
    } catch (err) {
      lastError = err;
      if (err instanceof HttpError && err.status === 404) {
        continue;
      }
      throw err;
    }
  }
  throw lastError ?? new Error('Rooms API not available');
};

export const listRooms = async (
  scope: Scope,
  options: { signal?: AbortSignal } = {}
): Promise<Room[]> => {
  let payload: unknown | null = null;
  const listEndpoints = ['/admin/rooms', '/rooms'];

  for (const endpoint of listEndpoints) {
    try {
      payload = await requestJson<unknown>(withParams(endpoint, scope), {
        signal: options.signal,
      });
      break;
    } catch (err) {
      if (err instanceof HttpError && err.status === 404) {
        continue;
      }
      throw err;
    }
  }

  if (!payload) {
    payload = await requestJson<unknown>(withParams('/admin/settings', scope), {
      signal: options.signal,
    });
  }

  const list = normalizeRoomsPayload(payload);
  const mapped = list.map(mapRoom);
  return scope.venueId
    ? mapped.filter((room) => room.venueId === scope.venueId)
    : mapped;
};

export const createRoom = async (
  scope: Scope,
  payload: { name: string; venueId?: string; seatCount?: number }
): Promise<Room> => {
  const body = {
    ...buildTenantPayload(scope),
    ...(payload.venueId ? { venueId: payload.venueId } : {}),
    name: payload.name.trim(),
    ...(typeof payload.seatCount === 'number'
      ? { seatCount: payload.seatCount }
      : {}),
  };
  const response = await requestWithFallback<unknown>(
    ['/admin/rooms', '/rooms'],
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }
  );
  return normalizeRoomPayload(response) ?? buildFallbackRoom(body.name, scope);
};

export const updateRoom = async (
  scope: Scope,
  roomId: string,
  payload: { name: string; seatCount?: number }
): Promise<Room> => {
  const query = buildParams(scope).toString();
  const suffix = query ? `?${query}` : '';
  const response = await requestWithFallback<unknown>(
    [`/admin/rooms/${roomId}${suffix}`, `/rooms/${roomId}${suffix}`],
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...buildTenantPayload(scope),
        name: payload.name.trim(),
        ...(typeof payload.seatCount === 'number'
          ? { seatCount: payload.seatCount }
          : {}),
      }),
    }
  );
  return normalizeRoomPayload(response) ?? buildFallbackRoom(payload.name, scope);
};

export const deleteRoom = async (scope: Scope, roomId: string) => {
  const query = buildParams(scope).toString();
  const suffix = query ? `?${query}` : '';
  await requestWithFallback<void>(
    [`/admin/rooms/${roomId}${suffix}`, `/rooms/${roomId}${suffix}`],
    { method: 'DELETE' }
  );
};
