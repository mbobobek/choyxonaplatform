import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { io } from 'socket.io-client';
import { HttpError, requestJson } from '../api/http';
import AdminLayout from '../components/layout/AdminLayout';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import Input from '../components/ui/Input';
import Skeleton from '../components/ui/Skeleton';
import { Table, TBody, TD, TH, THead, TR } from '../components/ui/Table';

type OrderStatus =
  | 'draft'
  | 'placed'
  | 'accepted'
  | 'completed'
  | 'cancelled'
  | 'unknown';

type OrderActionStatus = 'ACCEPTED' | 'COMPLETED' | 'CANCELLED';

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

interface OrdersResponse {
  orders?: ApiOrder[];
}

interface Order {
  id: string;
  orderId?: string;
  displayId: string;
  table: string;
  status: OrderStatus;
  total: number;
  time: string;
}

const statusVariantMap: Record<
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

const getSocketBase = () => {
  const base =
    import.meta.env.VITE_API_URL ?? import.meta.env.VITE_API_BASE_URL ?? '';
  if (!base) {
    return window.location.origin;
  }
  return base;
};

const mapApiOrder = (order: ApiOrder): Order => {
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

const OrdersPage = () => {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(0);
  const [actionLoading, setActionLoading] = useState<Record<string, boolean>>(
    {}
  );
  const [actionErrors, setActionErrors] = useState<Record<string, string>>({});

  const tenantCode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('tenantCode') ?? import.meta.env.VITE_TENANT_CODE ?? '';
  }, []);

  const tenantId = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('tenantId') ?? import.meta.env.VITE_TENANT_ID ?? '';
  }, []);

  const venueId = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('venueId') ?? import.meta.env.VITE_VENUE_ID ?? '';
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let isActive = true;
    const controller = new AbortController();

    const fetchOrders = async () => {
      setIsLoading(true);
      setError(null);

      if (!tenantCode && !tenantId) {
        setOrders([]);
        setIsLoading(false);
        setError(t('orders.error.tenantRequired'));
        if (import.meta.env.DEV) {
          console.error('Missing tenantCode or tenantId for /admin/orders');
        }
        return;
      }

      const params = new URLSearchParams();
      if (tenantCode) {
        params.set('tenantCode', tenantCode);
      } else if (tenantId) {
        params.set('tenantId', tenantId);
      }
      if (venueId) {
        params.set('venueId', venueId);
      }

      try {
        // API: GET /admin/orders?tenantCode=...&venueId=... (or tenantId)
        const data = await requestJson<OrdersResponse>(
          `/admin/orders?${params.toString()}`,
          { signal: controller.signal }
        );
        if (!isActive) {
          return;
        }
        const list = Array.isArray(data.orders) ? data.orders : [];
        const mapped = list.map(mapApiOrder);
        setOrders(mapped);
      } catch (err) {
        if (!isActive || controller.signal.aborted) {
          return;
        }
        setOrders([]);
        const message =
          err instanceof HttpError && err.status === 401
            ? t('orders.error.unauthorized')
            : t('orders.error.message');
        setError(message);
        if (import.meta.env.DEV) {
          console.error('Orders fetch failed', err);
        }
      } finally {
        if (isActive && !controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    fetchOrders();

    return () => {
      isActive = false;
      controller.abort();
    };
  }, [tenantCode, tenantId, venueId, debouncedQuery, statusFilter, requestId, t]);

  useEffect(() => {
    if (!tenantCode && !venueId) {
      return;
    }
    const socket = io(getSocketBase());
    const joinPayload: { tenantCode?: string; venueId?: string } = {};
    if (tenantCode) {
      joinPayload.tenantCode = tenantCode;
    }
    if (venueId) {
      joinPayload.venueId = venueId;
    }
    socket.emit('join', joinPayload);

    const handleChanged = () => {
      setRequestId((prev) => prev + 1);
    };

    socket.on('orders:changed', handleChanged);

    return () => {
      socket.off('orders:changed', handleChanged);
      socket.disconnect();
    };
  }, [tenantCode, venueId]);

  const filteredOrders = useMemo(() => {
    const normalizedQuery = debouncedQuery.trim().toLowerCase();

    return orders.filter((order) => {
      const matchesStatus =
        statusFilter === 'all' ? true : order.status === statusFilter;
      const matchesQuery =
        normalizedQuery.length === 0 ||
        order.id.toLowerCase().includes(normalizedQuery) ||
        order.table.toLowerCase().includes(normalizedQuery);

      return matchesStatus && matchesQuery;
    });
  }, [orders, debouncedQuery, statusFilter]);

  const formatSum = (value: number) =>
    `${value.toLocaleString('uz-UZ')} ${t('orders.sumSuffix')}`;

  const handleRetry = () => setRequestId((prev) => prev + 1);
  const handleStatusUpdate = async (
    order: Order,
    nextStatus: OrderActionStatus
  ) => {
    if (!order.orderId) {
      return;
    }
    const actionKey = order.orderId ?? order.id;
    if (!tenantCode && !tenantId) {
      setActionErrors((prev) => ({
        ...prev,
        [actionKey]: t('orders.error.tenantRequired'),
      }));
      return;
    }
    setActionLoading((prev) => ({ ...prev, [actionKey]: true }));
    setActionErrors((prev) => ({ ...prev, [actionKey]: '' }));
    const payload = tenantCode
      ? { tenantCode, orderId: order.orderId, status: nextStatus }
      : { tenantId, orderId: order.orderId, status: nextStatus };
    try {
      await requestJson('/admin/orders/set-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      setRequestId((prev) => prev + 1);
    } catch (err) {
      setActionErrors((prev) => ({
        ...prev,
        [actionKey]: t('orders.actions.error'),
      }));
      if (import.meta.env.DEV) {
        console.error('Order status update failed', err);
      }
    } finally {
      setActionLoading((prev) => ({ ...prev, [actionKey]: false }));
    }
  };
  const handleCopyId = async (orderId?: string) => {
    if (!orderId || !navigator.clipboard?.writeText) {
      return;
    }
    try {
      await navigator.clipboard.writeText(orderId);
    } catch {
      if (import.meta.env.DEV) {
        console.error('Failed to copy orderId');
      }
    }
  };

  const header = (
    <section className="ui-card">
      <div
        className="ui-card__body"
        style={{
          display: 'flex',
          gap: '16px',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div>
          <h2 className="ui-card__title">{t('pages.orders.heading')}</h2>
          <p className="ui-muted">{t('pages.orders.description')}</p>
        </div>
        <div
          style={{
            display: 'flex',
            gap: '12px',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
          }}
        >
          <div style={{ minWidth: '220px' }}>
            <Input
              label={t('orders.searchLabel')}
              placeholder={t('orders.searchPlaceholder')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div className="ui-field" style={{ minWidth: '180px' }}>
            <label className="ui-label" htmlFor="orders-status-filter">
              {t('orders.filters.label')}
            </label>
            <select
              id="orders-status-filter"
              className="ui-input"
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as OrderStatus | 'all')
              }
            >
              <option value="all">{t('orders.filters.all')}</option>
              <option value="draft">{t('orders.status.draft')}</option>
              <option value="placed">{t('orders.status.placed')}</option>
              <option value="accepted">{t('orders.status.accepted')}</option>
              <option value="completed">{t('orders.status.completed')}</option>
              <option value="cancelled">{t('orders.status.cancelled')}</option>
            </select>
          </div>
        </div>
      </div>
    </section>
  );

  let content: ReactNode = null;

  if (error) {
    content = (
      <section className="ui-card">
        <div
          className="ui-card__body"
          style={{
            display: 'flex',
            gap: '16px',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h3 className="ui-card__title">{t('orders.error.title')}</h3>
            <p className="ui-error">{error}</p>
          </div>
          <Button onClick={handleRetry}>{t('orders.actions.retry')}</Button>
        </div>
      </section>
    );
  } else if (isLoading) {
    content = (
      <Table rowActions>
        <THead>
          <TR>
            <TH>{t('orders.publicNo')}</TH>
            <TH>{t('orders.table.table')}</TH>
            <TH>{t('orders.table.status')}</TH>
            <TH>{t('orders.table.total')}</TH>
            <TH>{t('orders.table.time')}</TH>
            <TH actions>{t('orders.table.actions')}</TH>
          </TR>
        </THead>
        <TBody>
          {Array.from({ length: 5 }).map((_, index) => (
            <TR key={`order-skeleton-${index}`}>
              <TD>
                <Skeleton height={12} width="70%" />
              </TD>
              <TD>
                <Skeleton height={12} width="40%" />
              </TD>
              <TD>
                <Skeleton height={12} width="60%" />
              </TD>
              <TD>
                <Skeleton height={12} width="65%" />
              </TD>
              <TD>
                <Skeleton height={12} width="55%" />
              </TD>
              <TD actions>
                <Skeleton height={28} width="80px" />
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    );
  } else if (filteredOrders.length === 0) {
    content = (
      <section className="ui-card">
        <EmptyState
          title={t('orders.empty.title')}
          description={t('orders.empty.description')}
        />
      </section>
    );
  } else {
    content = (
      <Table rowActions>
        <THead>
          <TR>
            <TH>{t('orders.publicNo')}</TH>
            <TH>{t('orders.table.table')}</TH>
            <TH>{t('orders.table.status')}</TH>
            <TH>{t('orders.table.total')}</TH>
            <TH>{t('orders.table.time')}</TH>
            <TH actions>{t('orders.table.actions')}</TH>
          </TR>
        </THead>
        <TBody>
          {filteredOrders.map((order) => (
            <TR key={order.id}>
              <TD>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>{order.displayId}</span>
                  {order.orderId && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleCopyId(order.orderId)}
                      aria-label={t('orders.actions.copyId')}
                    >
                      {t('orders.actions.copyId')}
                    </Button>
                  )}
                </div>
              </TD>
              <TD>{order.table}</TD>
              <TD>
                <Badge variant={statusVariantMap[order.status]}>
                  {t(`orders.status.${order.status}`)}
                </Badge>
              </TD>
              <TD>{formatSum(order.total)}</TD>
              <TD>{order.time}</TD>
              <TD actions>
                {(order.status === 'placed' || order.status === 'draft') &&
                  order.orderId && (
                    <div style={{ display: 'grid', gap: '6px' }}>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={actionLoading[order.orderId]}
                          onClick={() => handleStatusUpdate(order, 'ACCEPTED')}
                        >
                          {t('orders.actions.accept')}
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          loading={actionLoading[order.orderId]}
                          onClick={() => handleStatusUpdate(order, 'CANCELLED')}
                        >
                          {t('orders.actions.cancel')}
                        </Button>
                      </div>
                      {actionErrors[order.orderId] && (
                        <span className="ui-error">
                          {actionErrors[order.orderId]}
                        </span>
                      )}
                    </div>
                  )}
                {order.status === 'accepted' && order.orderId && (
                  <div style={{ display: 'grid', gap: '6px' }}>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <Button
                        size="sm"
                        variant="primary"
                        loading={actionLoading[order.orderId]}
                        onClick={() => handleStatusUpdate(order, 'COMPLETED')}
                      >
                        {t('orders.actions.complete')}
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        loading={actionLoading[order.orderId]}
                        onClick={() => handleStatusUpdate(order, 'CANCELLED')}
                      >
                        {t('orders.actions.cancel')}
                      </Button>
                    </div>
                    {actionErrors[order.orderId] && (
                      <span className="ui-error">
                        {actionErrors[order.orderId]}
                      </span>
                    )}
                  </div>
                )}
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    );
  }

  return (
    <AdminLayout title={t('pages.orders.title')}>
      <div style={{ display: 'grid', gap: '16px' }}>
        {header}
        {content}
      </div>
    </AdminLayout>
  );
};

export default OrdersPage;
