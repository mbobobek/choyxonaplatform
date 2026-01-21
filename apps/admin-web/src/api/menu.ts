import { HttpError, requestJson } from './http';
import type { Scope } from '../features/rooms/scope';

export interface MenuCategoryDTO {
  id: string;
  name?: string | null;
  sortOrder?: number | null;
  isActive?: boolean | null;
  createdAt?: string;
}

export interface MenuItemDTO {
  id: string;
  name?: string | null;
  imageKey?: string | null;
  imageUrl?: string | null;
  imageUpdatedAt?: string | null;
  description?: string | null;
  price?: number | null;
  isActive?: boolean | null;
  sortOrder?: number | null;
  categoryId?: string | null;
  createdAt?: string;
}

export interface MenuCategory {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
  createdAt?: string;
}

export interface MenuItem {
  id: string;
  name: string;
  imageKey?: string | null;
  imageUrl: string;
  imageUpdatedAt?: string | null;
  description?: string | null;
  price?: number | null;
  isActive: boolean;
  sortOrder: number;
  categoryId: string;
  createdAt?: string;
}

interface MenuCategoryResponse {
  categories?: MenuCategoryDTO[];
  category?: MenuCategoryDTO;
}

interface MenuItemResponse {
  items?: MenuItemDTO[];
  item?: MenuItemDTO;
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

const mapCategory = (category: MenuCategoryDTO): MenuCategory => ({
  id: category.id,
  name: category.name?.trim() ?? '',
  sortOrder: typeof category.sortOrder === 'number' ? category.sortOrder : 0,
  isActive: category.isActive ?? true,
  createdAt: category.createdAt,
});

const mapItem = (item: MenuItemDTO): MenuItem => ({
  id: item.id,
  name: item.name?.trim() ?? '',
  imageKey: item.imageKey ?? null,
  imageUrl: item.imageUrl ?? '',
  imageUpdatedAt: item.imageUpdatedAt ?? null,
  description: item.description ?? null,
  price: typeof item.price === 'number' ? item.price : null,
  isActive: item.isActive ?? true,
  sortOrder: typeof item.sortOrder === 'number' ? item.sortOrder : 0,
  categoryId: item.categoryId ?? '',
  createdAt: item.createdAt,
});

export const listMenuCategories = async (
  scope: Scope,
  options: { signal?: AbortSignal } = {}
): Promise<MenuCategory[]> => {
  const payload = await requestJson<MenuCategoryResponse>(
    withParams('/admin/menu/categories', scope),
    { signal: options.signal }
  );
  const list = Array.isArray(payload.categories) ? payload.categories : [];
  return list.map(mapCategory);
};

export const createMenuCategory = async (
  scope: Scope,
  payload: { name: string; sortOrder?: number; isActive?: boolean }
): Promise<MenuCategory> => {
  const response = await requestJson<MenuCategoryResponse>(
    '/admin/menu/categories',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...buildTenantPayload(scope),
        ...(scope.venueId ? { venueId: scope.venueId } : {}),
        name: payload.name.trim(),
        ...(typeof payload.sortOrder === 'number'
          ? { sortOrder: payload.sortOrder }
          : {}),
        ...(typeof payload.isActive === 'boolean'
          ? { isActive: payload.isActive }
          : {}),
      }),
    }
  );
  if (!response.category) {
    throw new HttpError(500, response, 'Category create failed');
  }
  return mapCategory(response.category);
};

export const updateMenuCategory = async (
  scope: Scope,
  categoryId: string,
  payload: { name?: string; sortOrder?: number; isActive?: boolean }
): Promise<MenuCategory> => {
  const response = await requestJson<MenuCategoryResponse>(
    withParams(`/admin/menu/categories/${categoryId}`, scope),
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(payload.name ? { name: payload.name.trim() } : {}),
        ...(typeof payload.sortOrder === 'number'
          ? { sortOrder: payload.sortOrder }
          : {}),
        ...(typeof payload.isActive === 'boolean'
          ? { isActive: payload.isActive }
          : {}),
      }),
    }
  );
  if (!response.category) {
    throw new HttpError(500, response, 'Category update failed');
  }
  return mapCategory(response.category);
};

export const deleteMenuCategory = async (
  scope: Scope,
  categoryId: string
) => {
  await requestJson<{ ok: true }>(
    withParams(`/admin/menu/categories/${categoryId}`, scope),
    { method: 'DELETE' }
  );
};

export const listMenuItems = async (
  scope: Scope,
  options: { categoryId?: string; signal?: AbortSignal } = {}
): Promise<MenuItem[]> => {
  const params = buildParams(scope);
  if (options.categoryId) {
    params.set('categoryId', options.categoryId);
  }
  const query = params.toString();
  const response = await requestJson<MenuItemResponse>(
    query ? `/admin/menu/items?${query}` : '/admin/menu/items',
    { signal: options.signal }
  );
  const list = Array.isArray(response.items) ? response.items : [];
  return list.map(mapItem);
};

export const createMenuItem = async (
  scope: Scope,
  payload: {
    name: string;
    categoryId: string;
    imageKey?: string;
    imageUrl?: string;
    description?: string;
    price?: number;
    isActive?: boolean;
    sortOrder?: number;
  }
): Promise<MenuItem> => {
  const response = await requestJson<MenuItemResponse>('/admin/menu/items', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...buildTenantPayload(scope),
      ...(scope.venueId ? { venueId: scope.venueId } : {}),
      name: payload.name.trim(),
      categoryId: payload.categoryId,
      ...(payload.imageKey ? { imageKey: payload.imageKey } : {}),
      ...(payload.imageUrl ? { imageUrl: payload.imageUrl } : {}),
      ...(payload.description ? { description: payload.description.trim() } : {}),
      ...(typeof payload.price === 'number' ? { price: payload.price } : {}),
      ...(typeof payload.isActive === 'boolean'
        ? { isActive: payload.isActive }
        : {}),
      ...(typeof payload.sortOrder === 'number'
        ? { sortOrder: payload.sortOrder }
        : {}),
    }),
  });
  if (!response.item) {
    throw new HttpError(500, response, 'Item create failed');
  }
  return mapItem(response.item);
};

export const updateMenuItem = async (
  scope: Scope,
  itemId: string,
  payload: {
    name?: string;
    categoryId?: string;
    imageKey?: string;
    imageUrl?: string;
    description?: string;
    price?: number;
    isActive?: boolean;
    sortOrder?: number;
  }
): Promise<MenuItem> => {
  const response = await requestJson<MenuItemResponse>(
    withParams(`/admin/menu/items/${itemId}`, scope),
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(payload.name ? { name: payload.name.trim() } : {}),
        ...(payload.categoryId ? { categoryId: payload.categoryId } : {}),
        ...(payload.imageKey ? { imageKey: payload.imageKey } : {}),
        ...(payload.imageUrl ? { imageUrl: payload.imageUrl } : {}),
        ...(payload.description ? { description: payload.description.trim() } : {}),
        ...(typeof payload.price === 'number' ? { price: payload.price } : {}),
        ...(typeof payload.isActive === 'boolean'
          ? { isActive: payload.isActive }
          : {}),
        ...(typeof payload.sortOrder === 'number'
          ? { sortOrder: payload.sortOrder }
          : {}),
      }),
    }
  );
  if (!response.item) {
    throw new HttpError(500, response, 'Item update failed');
  }
  return mapItem(response.item);
};

export const deleteMenuItem = async (scope: Scope, itemId: string) => {
  await requestJson<{ ok: true }>(
    withParams(`/admin/menu/items/${itemId}`, scope),
    { method: 'DELETE' }
  );
};

const getApiBase = () => {
  const base =
    import.meta.env.VITE_API_URL ?? import.meta.env.VITE_API_BASE_URL ?? '';
  return base.endsWith('/') ? base.slice(0, -1) : base;
};

const buildUrl = (path: string) => {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  const base = getApiBase();
  if (!base) {
    return path.startsWith('/') ? path : `/${path}`;
  }
  return path.startsWith('/') ? `${base}${path}` : `${base}/${path}`;
};

export const uploadMenuImage = async (
  scope: Scope,
  file: File
): Promise<{ url: string; key: string }> => {
  const params = buildParams(scope);
  const query = params.toString();
  const target = query ? `/admin/uploads?${query}` : '/admin/uploads';
  const formData = new FormData();
  formData.append('file', file);
  if (scope.venueId) {
    formData.append('venueId', scope.venueId);
  }
  if (scope.tenantCode) {
    formData.append('tenantCode', scope.tenantCode);
  } else if (scope.tenantId) {
    formData.append('tenantId', scope.tenantId);
  }
  const headers = new Headers();
  const token = import.meta.env.VITE_ADMIN_TOKEN;
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const response = await fetch(buildUrl(target), {
    method: 'POST',
    headers,
    body: formData,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new HttpError(response.status, payload);
  }
  return payload as { url: string; key: string };
};
