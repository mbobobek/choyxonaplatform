export type Scope = {
  tenantCode?: string;
  tenantId?: string;
  venueId?: string;
};

const normalizeValue = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

export const getScope = (): Scope => {
  const params = new URLSearchParams(window.location.search);
  const tenantCode =
    normalizeValue(params.get('tenantCode')) ??
    normalizeValue(import.meta.env.VITE_TENANT_CODE);
  const tenantId =
    normalizeValue(params.get('tenantId')) ??
    normalizeValue(import.meta.env.VITE_TENANT_ID);
  const venueId =
    normalizeValue(params.get('venueId')) ??
    normalizeValue(import.meta.env.VITE_VENUE_ID);

  return {
    tenantCode,
    tenantId,
    venueId,
  };
};

export const buildScopeQuery = (scope: Scope) => {
  const params = new URLSearchParams();
  if (scope.tenantCode) {
    params.set('tenantCode', scope.tenantCode);
  } else if (scope.tenantId) {
    params.set('tenantId', scope.tenantId);
  }
  if (scope.venueId) {
    params.set('venueId', scope.venueId);
  }
  const query = params.toString();
  return query ? `?${query}` : '';
};
