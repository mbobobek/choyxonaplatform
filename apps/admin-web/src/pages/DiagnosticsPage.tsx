import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { HttpError, requestJson } from '../api/http';
import AdminLayout from '../components/layout/AdminLayout';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import Skeleton from '../components/ui/Skeleton';

interface DiagnosticsResponse {
  ok?: boolean;
  db?: { ok?: boolean };
  counts?: {
    tenants?: number;
    venues?: number;
    rooms?: number;
    nodes?: number;
    orderSnapshots?: number;
  };
  server?: { uptimeSeconds?: number; nowISO?: string };
}

const formatNow = (value?: string) => {
  if (!value) {
    return '-';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString('uz-UZ');
};

const DiagnosticsPage = () => {
  const { t } = useTranslation();
  const [data, setData] = useState<DiagnosticsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(0);

  useEffect(() => {
    let isActive = true;
    const controller = new AbortController();

    const fetchDiagnostics = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const response = await requestJson<DiagnosticsResponse>(
          '/admin/diagnostics',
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
            ? t('diagnostics.error.unauthorized')
            : t('diagnostics.error.message');
        setError(message);
        setData(null);
        if (import.meta.env.DEV) {
          console.error('Diagnostics fetch failed', err);
        }
      } finally {
        if (isActive && !controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    fetchDiagnostics();

    return () => {
      isActive = false;
      controller.abort();
    };
  }, [requestId, t]);

  const handleRefresh = () => setRequestId((prev) => prev + 1);

  const countCards = useMemo(() => {
    const counts = data?.counts;
    if (!counts) {
      return [];
    }
    return [
      {
        key: 'tenants',
        label: t('diagnostics.counts.tenants'),
        value: counts.tenants ?? 0,
      },
      {
        key: 'venues',
        label: t('diagnostics.counts.venues'),
        value: counts.venues ?? 0,
      },
      {
        key: 'rooms',
        label: t('diagnostics.counts.rooms'),
        value: counts.rooms ?? 0,
      },
      {
        key: 'nodes',
        label: t('diagnostics.counts.nodes'),
        value: counts.nodes ?? 0,
      },
      {
        key: 'orders',
        label: t('diagnostics.counts.orderSnapshots'),
        value: counts.orderSnapshots ?? 0,
      },
    ];
  }, [data?.counts, t]);

  const dbOk = data?.db?.ok ?? false;
  const uptimeSeconds = Math.round(data?.server?.uptimeSeconds ?? 0);
  const nowLabel = formatNow(data?.server?.nowISO);

  const actions = (
    <Button size="sm" variant="secondary" onClick={handleRefresh}>
      {t('diagnostics.actions.refresh')}
    </Button>
  );

  let content: ReactNode = null;

  if (error) {
    content = (
      <section className="ui-card">
        <div
          className="ui-card__body"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h3 className="ui-card__title">{t('diagnostics.error.title')}</h3>
            <p className="ui-error">{error}</p>
          </div>
          <Button onClick={handleRefresh}>{t('diagnostics.actions.refresh')}</Button>
        </div>
      </section>
    );
  } else if (isLoading || !data) {
    content = (
      <section
        style={{
          display: 'grid',
          gap: '16px',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        }}
      >
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={`diag-skeleton-${index}`} className="ui-card">
            <div className="ui-card__body" style={{ display: 'grid', gap: '10px' }}>
              <Skeleton height={12} width="40%" />
              <Skeleton height={20} width="60%" />
              <Skeleton height={10} width="70%" />
            </div>
          </div>
        ))}
      </section>
    );
  } else if (countCards.length === 0) {
    content = (
      <section className="ui-card">
        <EmptyState
          title={t('emptyState.title')}
          description={t('emptyState.description')}
        />
      </section>
    );
  } else {
    content = (
      <section
        style={{
          display: 'grid',
          gap: '16px',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        }}
      >
        <div className="ui-card">
          <div className="ui-card__body" style={{ display: 'grid', gap: '8px' }}>
            <span className="ui-muted">{t('diagnostics.cards.db')}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Badge variant={dbOk ? 'success' : 'error'}>
                {dbOk
                  ? t('diagnostics.status.connected')
                  : t('diagnostics.status.disconnected')}
              </Badge>
            </div>
            <div className="ui-muted" style={{ display: 'grid', gap: '4px' }}>
              <span>
                {t('diagnostics.server.uptime')}: {uptimeSeconds}{' '}
                {t('diagnostics.units.seconds')}
              </span>
              <span>
                {t('diagnostics.server.now')}: {nowLabel}
              </span>
            </div>
          </div>
        </div>
        {countCards.map((card) => (
          <div key={card.key} className="ui-card">
            <div className="ui-card__body" style={{ display: 'grid', gap: '8px' }}>
              <span className="ui-muted">{card.label}</span>
              <div style={{ fontSize: '22px', fontWeight: 600 }}>
                {Number(card.value).toLocaleString('uz-UZ')}
              </div>
            </div>
          </div>
        ))}
      </section>
    );
  }

  return (
    <AdminLayout title={t('pages.diagnostics.title')} actions={actions}>
      <div style={{ display: 'grid', gap: '16px' }}>
        <section className="ui-card">
          <div className="ui-card__body">
            <h2 className="ui-card__title">{t('pages.diagnostics.heading')}</h2>
            <p className="ui-muted">{t('pages.diagnostics.description')}</p>
          </div>
        </section>
        {content}
      </div>
    </AdminLayout>
  );
};

export default DiagnosticsPage;
