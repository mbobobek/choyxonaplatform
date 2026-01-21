import { HttpError, requestJson } from './http';
import type { Scope } from '../features/rooms/scope';

export interface EmployeeCategoryDTO {
  id: string;
  name?: string | null;
  isSystem?: boolean | null;
}

export interface EmployeeCategory {
  id: string;
  name: string;
  isSystem: boolean;
}

interface EmployeeCategoryResponse {
  items?: EmployeeCategoryDTO[];
  item?: EmployeeCategoryDTO;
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

const buildTenantPayload = (scope: Scope) => {
  if (scope.tenantCode) {
    return { tenantCode: scope.tenantCode };
  }
  if (scope.tenantId) {
    return { tenantId: scope.tenantId };
  }
  return {};
};

const mapCategory = (category: EmployeeCategoryDTO): EmployeeCategory => ({
  id: category.id,
  name: category.name?.trim() ?? '',
  isSystem: category.isSystem ?? false,
});

export const listEmployeeCategories = async (
  scope: Scope,
  options: { signal?: AbortSignal } = {}
): Promise<EmployeeCategory[]> => {
  const params = buildParams(scope);
  const query = params.toString();
  const response = await requestJson<EmployeeCategoryResponse>(
    query ? `/admin/employee-categories?${query}` : '/admin/employee-categories',
    { signal: options.signal }
  );
  const list = Array.isArray(response.items) ? response.items : [];
  return list.map(mapCategory);
};

export const createEmployeeCategory = async (
  scope: Scope,
  payload: { name: string }
): Promise<EmployeeCategory> => {
  const response = await requestJson<EmployeeCategoryResponse>(
    '/admin/employee-categories',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...buildTenantPayload(scope),
        ...(scope.venueId ? { venueId: scope.venueId } : {}),
        name: payload.name.trim(),
      }),
    }
  );
  if (!response.item) {
    throw new HttpError(500, response, 'Employee category create failed');
  }
  return mapCategory(response.item);
};
