import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HttpError, requestJson } from '../api/http';
import AdminLayout from '../components/layout/AdminLayout';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import Skeleton from '../components/ui/Skeleton';
import { Table, TBody, TD, TH, THead, TR } from '../components/ui/Table';

interface DashboardResponse {
  kpi?: {
    activeCount?: number;
    todayCompletedCount?: number;
    todayRevenue?: number;
  };
  recentOrders?: Array<{
    publicNo?: string | null;
    status?: string | null;
    total?: number | null;
    roomName?: string | null;
    createdAt?: string;
  }>;
}

const formatMoney = (value?: number, suffix = '') => {
  if (!Number.isFinite(value)) {
    return `0 ${suffix}`.trim();
  }
  return `${Number(value).toLocaleString('uz-UZ')} ${suffix}`.trim();
};

const formatDateTime = (value?: string) => {
  if (!value) {
    return '-';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString('uz-UZ', { hour: '2-digit', minute: '2-digit' });
};

const DashboardPage = () => {
  const { t } = useTranslation();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(0);

  const tenantCode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('tenantCode') ?? import.meta.env.VITE_TENANT_CODE ?? '';
  }, []);

  const tenantId = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('tenantId') ?? import.meta.env.VITE_TENANT_ID ?? '';
  }, []);

  useEffect(() => {
    let isActive = true;
    const controller = new AbortController();

    const fetchDashboard = async () => {
      setIsLoading(true);
      setError(null);

      if (!tenantCode && !tenantId) {
        setData(null);
        setIsLoading(false);
        setError(t('orders.error.tenantRequired'));
        return;
      }

      const params = new URLSearchParams();
      if (tenantCode) {
        params.set('tenantCode', tenantCode);
      } else if (tenantId) {
        params.set('tenantId', tenantId);
      }

      try {
        const response = await requestJson<DashboardResponse>(
          `/admin/dashboard?${params.toString()}`,
          { signal: controller.signal }
        );
        if (!isActive) {
          return;
        }
        setData(response);
      } catch (err) {
        if (!isActive || controller.signal.aborted) {
          return;
        }
        const message =
          err instanceof HttpError && err.status === 401
            ? t('dashboard.error.unauthorized')
            : t('dashboard.error.message');
        setError(message);
        setData(null);
        if (import.meta.env.DEV) {
          console.error('Dashboard fetch failed', err);
        }
      } finally {
        if (isActive && !controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    fetchDashboard();

    return () => {
      isActive = false;
      controller.abort();
    };
  }, [requestId, tenantCode, tenantId, t]);

  const handleRefresh = () => setRequestId((prev) => prev + 1);

  const kpiCards = useMemo(() => {
    const kpi = data?.kpi;
    return [
      {
        key: 'active',
        label: t('dashboard.kpi.activeOrders'),
        value: kpi?.activeCount ?? 0,
      },
      {
        key: 'completed',
        label: t('dashboard.kpi.todayCompleted'),
        value: kpi?.todayCompletedCount ?? 0,
      },
      {
        key: 'revenue',
        label: t('dashboard.kpi.todayRevenue'),
        value: formatMoney(kpi?.todayRevenue ?? 0, t('orders.sumSuffix')),
      },
    ];
  }, [data?.kpi, t]);

  const recentOrders = Array.isArray(data?.recentOrders)
    ? data?.recentOrders ?? []
    : [];

  return (
    <AdminLayout title={t('pages.dashboard.title')} actions={<Button size="sm" variant="secondary" onClick={handleRefresh}>{t('dashboard.actions.refresh')}</Button>}>
      <div style={{ display: 'grid', gap: '16px' }}>
        <section className="ui-card">
          <div className="ui-card__body">
            <h2 className="ui-card__title">{t('pages.dashboard.heading')}</h2>
            <p className="ui-muted">{t('pages.dashboard.description')}</p>
          </div>
        </section>

        {error ? (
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
                <h3 className="ui-card__title">{t('dashboard.error.title')}</h3>
                <p className="ui-error">{error}</p>
              </div>
              <Button onClick={handleRefresh}>{t('dashboard.actions.refresh')}</Button>
            </div>
          </section>
        ) : isLoading ? (
          <section
            style={{
              display: 'grid',
              gap: '16px',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            }}
          >
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={`kpi-skel-${index}`} className="ui-card">
                <div className="ui-card__body" style={{ display: 'grid', gap: '10px' }}>
                  <Skeleton height={12} width="40%" />
                  <Skeleton height={22} width="60%" />
                </div>
              </div>
            ))}
          </section>
        ) : (
          <section
            style={{
              display: 'grid',
              gap: '16px',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            }}
          >
            {kpiCards.map((card) => (
              <div key={card.key} className="ui-card">
                <div className="ui-card__body" style={{ display: 'grid', gap: '8px' }}>
                  <span className="ui-muted">{card.label}</span>
                  <div style={{ fontSize: '22px', fontWeight: 600 }}>{card.value}</div>
                </div>
              </div>
            ))}
          </section>
        )}

        <section className="ui-card">
          <div className="ui-card__body" style={{ display: 'grid', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <h3 className="ui-card__title" style={{ margin: 0 }}>
                {t('dashboard.recent.title')}
              </h3>
              <Badge variant="info">{recentOrders.length}</Badge>
            </div>
            {isLoading ? (
              <Table>
                <THead>
                  <TR>
                    <TH>{t('orders.publicNo')}</TH>
                    <TH>{t('orders.table.table')}</TH>
                    <TH>{t('orders.table.status')}</TH>
                    <TH>{t('orders.table.total')}</TH>
                    <TH>{t('orders.table.time')}</TH>
                  </TR>
                </THead>
                <TBody>
                  {Array.from({ length: 3 }).map((_, index) => (
                    <TR key={`recent-skel-${index}`}>
                      <TD>
                        <Skeleton height={12} width="50%" />
                      </TD>
                      <TD>
                        <Skeleton height={12} width="40%" />
                      </TD>
                      <TD>
                        <Skeleton height={12} width="60%" />
                      </TD>
                      <TD>
                        <Skeleton height={12} width="50%" />
                      </TD>
                      <TD>
                        <Skeleton height={12} width="50%" />
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            ) : recentOrders.length === 0 ? (
              <EmptyState
                title={t('dashboard.recent.emptyTitle')}
                description={t('dashboard.recent.emptyDescription')}
              />
            ) : (
              <Table>
                <THead>
                  <TR>
                    <TH>{t('orders.publicNo')}</TH>
                    <TH>{t('orders.table.table')}</TH>
                    <TH>{t('orders.table.status')}</TH>
                    <TH>{t('orders.table.total')}</TH>
                    <TH>{t('orders.table.time')}</TH>
                  </TR>
                </THead>
                <TBody>
                  {recentOrders.map((order, index) => {
                    const statusKey = order.status
                      ? order.status.toLowerCase()
                      : 'unknown';
                    const rowKey =
                      order.publicNo ?? order.createdAt ?? `recent-${index}`;
                    return (
                      <TR key={rowKey}>
                        <TD>{order.publicNo ?? '-'}</TD>
                        <TD>{order.roomName ?? '-'}</TD>
                        <TD>
                          <Badge variant={statusKey === 'completed' ? 'success' : 'warn'}>
                            {t(`orders.status.${statusKey}`)}
                          </Badge>
                        </TD>
                        <TD>{formatMoney(order.total ?? 0, t('orders.sumSuffix'))}</TD>
                        <TD>{formatDateTime(order.createdAt)}</TD>
                      </TR>
                    );
                  })}
                </TBody>
              </Table>
            )}
          </div>
        </section>
      </div>
    </AdminLayout>
  );
};

export default DashboardPage;
