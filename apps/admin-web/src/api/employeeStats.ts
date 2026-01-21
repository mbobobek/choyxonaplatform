import { requestJson } from './http';
import type { Scope } from '../features/rooms/scope';

export interface EmployeeStats {
  total: number;
  active: number;
  inactive: number;
  categoriesCount: number;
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

export const getEmployeeStats = async (
  scope: Scope,
  options: { signal?: AbortSignal } = {}
): Promise<EmployeeStats> => {
  const params = buildParams(scope);
  const query = params.toString();
  return requestJson<EmployeeStats>(
    query ? `/admin/employees/stats?${query}` : '/admin/employees/stats',
    { signal: options.signal }
  );
};
