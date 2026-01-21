const FALLBACK_IMAGE = '/placeholder.png';

const normalizeBaseUrl = (value: string) =>
  value.endsWith('/') ? value.slice(0, -1) : value;

const isAbsoluteUrl = (value: string) => /^https?:\/\//i.test(value);

const resolveFromKey = (key?: string | null) => {
  const trimmed = key?.trim();
  if (!trimmed) {
    return undefined;
  }
  const base = normalizeBaseUrl(import.meta.env.VITE_ASSETS_BASE_URL ?? '');
  if (!base) {
    return undefined;
  }
  const normalizedKey = trimmed.startsWith('/') ? trimmed.slice(1) : trimmed;
  return `${base}/${normalizedKey}`;
};

export const resolveAssetUrl = (
  imageUrl?: string | null,
  imageKey?: string | null
) => {
  const trimmed = imageUrl?.trim();
  if (trimmed) {
    if (isAbsoluteUrl(trimmed)) {
      return trimmed;
    }
    const base = normalizeBaseUrl(import.meta.env.VITE_API_URL ?? '');
    if (base) {
      if (trimmed.startsWith('/uploads/')) {
        return `${base}${trimmed}`;
      }
      const normalizedPath = trimmed.startsWith('/') ? trimmed.slice(1) : trimmed;
      return `${base}/${normalizedPath}`;
    }
    return trimmed;
  }
  return resolveFromKey(imageKey) ?? FALLBACK_IMAGE;
};
