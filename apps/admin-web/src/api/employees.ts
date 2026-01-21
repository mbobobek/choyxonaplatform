import { HttpError, requestJson } from './http';
import type { Scope } from '../features/rooms/scope';

export interface EmployeeDTO {
  id: string;
  fullName?: string | null;
  phone?: string | null;
  categoryId?: string | null;
  categoryName?: string | null;
  positionTitle?: string | null;
  isActive?: boolean | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface Employee {
  id: string;
  fullName: string;
  phone: string;
  categoryId: string;
  categoryName: string;
  positionTitle?: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

interface EmployeesResponse {
  items?: EmployeeDTO[];
  item?: EmployeeDTO;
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

const withParams = (path: string, scope: Scope, extras?: Record<string, string>) => {
  const params = buildParams(scope);
  if (extras) {
    Object.entries(extras).forEach(([key, value]) => {
      if (value) {
        params.set(key, value);
      }
    });
  }
  const query = params.toString();
  return query ? `${path}?${query}` : path;
};

const mapEmployee = (employee: EmployeeDTO): Employee => ({
  id: employee.id,
  fullName: employee.fullName?.trim() ?? '',
  phone: employee.phone?.trim() ?? '',
  categoryId: employee.categoryId ?? '',
  categoryName: employee.categoryName?.trim() ?? '',
  positionTitle: employee.positionTitle ?? null,
  isActive: employee.isActive ?? true,
  createdAt: employee.createdAt,
  updatedAt: employee.updatedAt,
});

export const listEmployees = async (
  scope: Scope,
  options: {
    isActive?: boolean;
    categoryId?: string;
    q?: string;
    signal?: AbortSignal;
  } = {}
): Promise<Employee[]> => {
  const params = buildParams(scope);
  if (typeof options.isActive === 'boolean') {
    params.set('isActive', String(options.isActive));
  }
  if (options.categoryId) {
    params.set('categoryId', options.categoryId);
  }
  if (options.q) {
    params.set('q', options.q);
  }
  const query = params.toString();
  const response = await requestJson<EmployeesResponse>(
    query ? `/admin/employees?${query}` : '/admin/employees',
    { signal: options.signal }
  );
  const list = Array.isArray(response.items) ? response.items : [];
  return list.map(mapEmployee);
};

export const createEmployee = async (
  scope: Scope,
  payload: {
    fullName: string;
    phone: string;
    categoryId: string;
    positionTitle?: string;
  }
): Promise<Employee> => {
  const response = await requestJson<EmployeesResponse>('/admin/employees', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...buildTenantPayload(scope),
      ...(scope.venueId ? { venueId: scope.venueId } : {}),
      fullName: payload.fullName.trim(),
      phone: payload.phone.trim(),
      categoryId: payload.categoryId,
      ...(payload.positionTitle ? { positionTitle: payload.positionTitle.trim() } : {}),
    }),
  });
  if (!response.item) {
    throw new HttpError(500, response, 'Employee create failed');
  }
  return mapEmployee(response.item);
};

export const updateEmployee = async (
  scope: Scope,
  employeeId: string,
  payload: {
    fullName?: string;
    phone?: string;
    categoryId?: string;
    positionTitle?: string;
    isActive?: boolean;
  }
): Promise<Employee> => {
  const response = await requestJson<EmployeesResponse>(
    withParams(`/admin/employees/${employeeId}`, scope),
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(payload.fullName ? { fullName: payload.fullName.trim() } : {}),
        ...(payload.phone ? { phone: payload.phone.trim() } : {}),
        ...(payload.categoryId ? { categoryId: payload.categoryId } : {}),
        ...(payload.positionTitle
          ? { positionTitle: payload.positionTitle.trim() }
          : {}),
        ...(typeof payload.isActive === 'boolean'
          ? { isActive: payload.isActive }
          : {}),
      }),
    }
  );
  if (!response.item) {
    throw new HttpError(500, response, 'Employee update failed');
  }
  return mapEmployee(response.item);
};
