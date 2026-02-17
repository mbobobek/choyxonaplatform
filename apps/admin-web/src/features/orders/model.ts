export type OrderStatus =
  | 'draft'
  | 'placed'
  | 'accepted'
  | 'completed'
  | 'cancelled'
  | 'unknown';

export type OrderActionStatus = 'ACCEPTED' | 'COMPLETED' | 'CANCELLED';

interface ApiOrder {
  id?: string;
  orderId?: string;
  publicNo?: string;
  roomId?: string;
  roomName?: string | null;
  table?: string;
  totalPrice?: number;
  total?: number;
  completedAt?: string;
  createdAt?: string;
  status?: string;
}

export interface OrdersResponse {
  orders?: ApiOrder[];
}

export interface Order {
  id: string;
  orderId?: string;
  displayId: string;
  table: string;
  status: OrderStatus;
  total: number;
  time: string;
}

export const statusVariantMap: Record<
  OrderStatus,
  'success' | 'warn' | 'error' | 'info' | 'neutral'
> = {
  draft: 'neutral',
  placed: 'warn',
  accepted: 'info',
  completed: 'success',
  cancelled: 'error',
  unknown: 'neutral',
};

const normalizeStatus = (status?: string, completedAt?: string): OrderStatus => {
  const normalized = status?.toLowerCase();
  if (
    normalized === 'draft' ||
    normalized === 'placed' ||
    normalized === 'accepted' ||
    normalized === 'completed' ||
    normalized === 'cancelled'
  ) {
    return normalized as OrderStatus;
  }
  if (normalized === 'new') {
    return 'placed';
  }
  if (normalized === 'preparing' || normalized === 'ready') {
    return 'accepted';
  }
  if (normalized === 'served') {
    return 'completed';
  }
  if (completedAt) {
    return 'completed';
  }
  return 'unknown';
};

const formatOrderTime = (value?: string) => {
  if (!value) {
    return '-';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '-';
  }
  return date.toLocaleTimeString('uz-UZ', {
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatShortId = (value?: string) => {
  if (!value) {
    return '-';
  }
  if (value.length <= 8) {
    return value;
  }
  return `${value.slice(0, 4)}...${value.slice(-4)}`;
};

export const mapApiOrder = (order: ApiOrder): Order => {
  const status = normalizeStatus(order.status, order.completedAt);
  const orderId = order.orderId ?? order.id ?? '';
  const displayId = order.publicNo ?? formatShortId(orderId);
  return {
    id: orderId || displayId,
    orderId: orderId || undefined,
    displayId,
    table: order.roomName ?? '-',
    status,
    total: Number.isFinite(order.total)
      ? order.total ?? 0
      : Number.isFinite(order.totalPrice)
        ? order.totalPrice ?? 0
        : 0,
    time: formatOrderTime(order.completedAt ?? order.createdAt),
  };
};
