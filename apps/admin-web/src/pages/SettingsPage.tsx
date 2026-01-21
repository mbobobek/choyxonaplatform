import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { HttpError, requestJson } from '../api/http';
import AdminLayout from '../components/layout/AdminLayout';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import Skeleton from '../components/ui/Skeleton';

interface SettingsVenue {
  id: string;
  name?: string | null;
  createdAt?: string;
  tenantId?: string;
}

interface SettingsRoom {
  id: string;
  name?: string | null;
  venueId?: string;
  createdAt?: string;
}

interface SettingsNode {
  id: string;
  name?: string | null;
  venueId?: string;
  createdAt?: string;
}

interface SettingsResponse {
  tenant?: { id: string; code?: string | null; name?: string | null };
  venues?: SettingsVenue[];
  rooms?: SettingsRoom[];
  nodes?: SettingsNode[];
}

const SettingsPage = () => {
  const { t } = useTranslation();
  const [data, setData] = useState<SettingsResponse | null>(null);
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

    const fetchSettings = async () => {
      setIsLoading(true);
      setError(null);

      if (!tenantCode && !tenantId) {
        setData(null);
        setIsLoading(false);
        setError(t('settings.error.tenantRequired'));
        if (import.meta.env.DEV) {
          console.error('Missing tenantCode or tenantId for /admin/settings');
        }
        return;
      }

      const params = new URLSearchParams();
      if (tenantCode) {
        params.set('tenantCode', tenantCode);
      } else if (tenantId) {
        params.set('tenantId', tenantId);
      }

      try {
        const response = await requestJson<SettingsResponse>(
          `/admin/settings?${params.toString()}`,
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
            ? t('settings.error.unauthorized')
            : t('settings.error.message');
        setError(message);
        setData(null);
        if (import.meta.env.DEV) {
          console.error('Settings fetch failed', err);
        }
      } finally {
        if (isActive && !controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    fetchSettings();

    return () => {
      isActive = false;
      controller.abort();
    };
  }, [requestId, tenantCode, tenantId, t]);

  const handleRefresh = () => setRequestId((prev) => prev + 1);

  const actions = (
    <Button size="sm" variant="secondary" onClick={handleRefresh}>
      {t('diagnostics.actions.refresh')}
    </Button>
  );

  const renderList = (
    items: Array<{ id: string; name?: string | null; venueId?: string }>,
    metaLabel?: string
  ) => {
    if (items.length === 0) {
      return (
        <EmptyState
          title={t('emptyState.title')}
          description={t('emptyState.description')}
        />
      );
    }
    return (
      <ul
        style={{
          listStyle: 'none',
          margin: 0,
          padding: 0,
          display: 'grid',
          gap: '12px',
        }}
      >
        {items.map((item) => (
          <li
            key={item.id}
            style={{
              display: 'grid',
              gap: '4px',
              padding: '12px',
              borderRadius: '12px',
              border: '1px solid var(--ui-border)',
              background: 'var(--ui-surface-2)',
            }}
          >
            <div style={{ fontWeight: 600 }}>
              {item.name && item.name.trim() ? item.name : '-'}
            </div>
            <div className="ui-muted">
              {t('settings.labels.id')}: {item.id}
            </div>
            {metaLabel && item.venueId && (
              <div className="ui-muted">
                {metaLabel}: {item.venueId}
              </div>
            )}
          </li>
        ))}
      </ul>
    );
  };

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
            <h3 className="ui-card__title">{t('settings.error.title')}</h3>
            <p className="ui-error">{error}</p>
          </div>
          <Button onClick={handleRefresh}>{t('diagnostics.actions.refresh')}</Button>
        </div>
      </section>
    );
  } else if (isLoading || !data) {
    content = (
      <section style={{ display: 'grid', gap: '16px' }}>
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={`settings-skel-${index}`} className="ui-card">
            <div className="ui-card__body" style={{ display: 'grid', gap: '10px' }}>
              <Skeleton height={12} width="30%" />
              <Skeleton height={20} width="60%" />
              <Skeleton height={10} width="50%" />
            </div>
          </div>
        ))}
      </section>
    );
  } else {
    const tenant = data.tenant;
    const venues = Array.isArray(data.venues) ? data.venues : [];
    const rooms = Array.isArray(data.rooms) ? data.rooms : [];
    const nodes = Array.isArray(data.nodes) ? data.nodes : [];

    content = (
      <section style={{ display: 'grid', gap: '16px' }}>
        <section className="ui-card">
          <div className="ui-card__body" style={{ display: 'grid', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
              <div>
                <h3 className="ui-card__title">{t('settings.sections.tenant')}</h3>
                <div style={{ fontSize: '18px', fontWeight: 600 }}>
                  {tenant?.name ?? '-'}
                </div>
                <div className="ui-muted">
                  {t('settings.labels.id')}: {tenant?.id ?? '-'}
                </div>
              </div>
              {tenant?.code && <Badge variant="info">{tenant.code}</Badge>}
            </div>
          </div>
        </section>

        <section className="ui-card">
          <div className="ui-card__body" style={{ display: 'grid', gap: '12px' }}>
            <h3 className="ui-card__title">{t('settings.sections.venues')}</h3>
            {renderList(venues)}
          </div>
        </section>

        <section className="ui-card">
          <div className="ui-card__body" style={{ display: 'grid', gap: '12px' }}>
            <h3 className="ui-card__title">{t('settings.sections.rooms')}</h3>
            {renderList(rooms, t('settings.labels.venue'))}
          </div>
        </section>

        <section className="ui-card">
          <div className="ui-card__body" style={{ display: 'grid', gap: '12px' }}>
            <h3 className="ui-card__title">{t('settings.sections.nodes')}</h3>
            {renderList(nodes, t('settings.labels.venue'))}
          </div>
        </section>
      </section>
    );
  }

  return (
    <AdminLayout title={t('pages.settings.title')} actions={actions}>
      <div style={{ display: 'grid', gap: '16px' }}>
        <section className="ui-card">
          <div className="ui-card__body">
            <h2 className="ui-card__title">{t('pages.settings.heading')}</h2>
            <p className="ui-muted">{t('pages.settings.description')}</p>
          </div>
        </section>
        {content}
      </div>
    </AdminLayout>
  );
};

export default SettingsPage;
