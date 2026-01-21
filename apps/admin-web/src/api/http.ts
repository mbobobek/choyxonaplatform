export class HttpError extends Error {
  status: number;
  payload: unknown;

  constructor(status: number, payload: unknown, message = 'Request failed') {
    super(message);
    this.status = status;
    this.payload = payload;
  }
}

const getApiBase = () => {
  const base =
    import.meta.env.VITE_API_URL ?? import.meta.env.VITE_API_BASE_URL ?? '';
  if (!base && import.meta.env.DEV) {
    console.error('Missing VITE_API_URL for API base');
  }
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

const parseResponse = async (response: Response) => {
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }
  return response.text();
};

export async function requestJson<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  const token = import.meta.env.VITE_ADMIN_TOKEN;
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(buildUrl(path), {
    ...options,
    headers,
  });
  const payload = await parseResponse(response);

  if (!response.ok) {
    throw new HttpError(response.status, payload);
  }

  return payload as T;
}
