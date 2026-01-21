import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { MenuCategory } from '../api/menu';
import { createMenuItem, listMenuCategories, uploadMenuImage } from '../api/menu';
import { HttpError } from '../api/http';
import AdminLayout from '../components/layout/AdminLayout';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Input from '../components/ui/Input';
import Skeleton from '../components/ui/Skeleton';
import ArrowLeftIcon from '../components/ui/icons/ArrowLeftIcon';
import { buildScopeQuery, getScope } from '../features/rooms/scope';
import { resolveAssetUrl } from '../utils/resolveAssetUrl';

const normalizeSortOrder = (value?: number | null) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '0';
  }
  return String(Math.max(0, Math.round(value)));
};

const getNameError = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'Taom nomini kiriting.';
  }
  if (trimmed.length < 2) {
    return "Taom nomi kamida 2 ta belgi bo'lishi kerak.";
  }
  if (trimmed.length > 80) {
    return 'Taom nomi 80 ta belgidan oshmasligi kerak.';
  }
  return null;
};

const getSortOrderError = (value: string) => {
  if (!value.trim()) {
    return 'Tartib raqamini kiriting.';
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    return "Tartib 0 yoki undan katta butun son bo'lishi kerak.";
  }
  return null;
};

const getPriceError = (value: string) => {
  if (!value.trim()) {
    return null;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    return 'Narx 0 yoki undan katta butun son bo\'lishi kerak.';
  }
  return null;
};

const CreateItemPage = () => {
  const scope = useMemo(() => getScope(), []);
  const { tenantCode, tenantId, venueId } = scope;
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const preselectedCategoryId = searchParams.get('categoryId') ?? '';
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [isLoadingCategories, setIsLoadingCategories] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [imageKey, setImageKey] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [sortOrder, setSortOrder] = useState(normalizeSortOrder(0));
  const [isActive, setIsActive] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [nameTouched, setNameTouched] = useState(false);
  const [orderTouched, setOrderTouched] = useState(false);
  const [priceTouched, setPriceTouched] = useState(false);
  const hasSetInitialCategory = useRef(false);

  useEffect(() => {
    let isActiveFetch = true;
    const controller = new AbortController();
    const fetchCategories = async () => {
      setIsLoadingCategories(true);
      setError(null);
      if (!tenantCode && !tenantId) {
        setError('Tenant code yoki ID talab qilinadi.');
        setIsLoadingCategories(false);
        return;
      }
      if (!venueId) {
        setError('Venue ID talab qilinadi.');
        setIsLoadingCategories(false);
        return;
      }
      try {
        const data = await listMenuCategories(scope, {
          signal: controller.signal,
        });
        if (!isActiveFetch) {
          return;
        }
        setCategories(data);
      } catch (err) {
        if (!isActiveFetch || controller.signal.aborted) {
          return;
        }
        const message =
          err instanceof HttpError && err.status === 401
            ? "Ruxsat yo'q. Tokenni tekshiring."
            : "Kategoriyalarni yuklab bo'lmadi.";
        setError(message);
      } finally {
        if (isActiveFetch && !controller.signal.aborted) {
          setIsLoadingCategories(false);
        }
      }
    };
    fetchCategories();
    return () => {
      isActiveFetch = false;
      controller.abort();
    };
  }, [tenantCode, tenantId, venueId, scope]);

  useEffect(() => {
    if (hasSetInitialCategory.current) {
      return;
    }
    if (categories.length === 0) {
      return;
    }
    const preferred =
      preselectedCategoryId &&
      categories.some((category) => category.id === preselectedCategoryId)
        ? preselectedCategoryId
        : categories[0].id;
    setCategoryId(preferred);
    hasSetInitialCategory.current = true;
  }, [categories, preselectedCategoryId]);

  const nameError = getNameError(name);
  const orderError = getSortOrderError(sortOrder);
  const priceError = getPriceError(price);
  const showNameError = submitAttempted || nameTouched;
  const showOrderError = submitAttempted || orderTouched;
  const showPriceError = submitAttempted || priceTouched;
  const categoryError =
    submitAttempted && !categoryId ? 'Kategoriya tanlang.' : null;
  const imageError =
    submitAttempted && !imageKey && !imageUrl ? 'Rasm yuklanishi shart.' : null;
  const resolvedImageUrl = resolveAssetUrl(imageUrl, imageKey);

  const canSubmit =
    !nameError &&
    !orderError &&
    !priceError &&
    !!categoryId &&
    (!!imageKey || !!imageUrl) &&
    !isSaving &&
    !isUploading;

  const buildMenuUrl = (selectedId?: string) => {
    const params = new URLSearchParams(buildScopeQuery(scope).slice(1));
    if (selectedId) {
      params.set('categoryId', selectedId);
    }
    const query = params.toString();
    return query ? `/menu?${query}` : '/menu';
  };

  const buildMenuFallbackUrl = () => {
    const params = new URLSearchParams(searchParams);
    if (!params.get('tenantCode') && scope.tenantCode) {
      params.set('tenantCode', scope.tenantCode);
    }
    if (!params.get('tenantCode') && !params.get('tenantId') && scope.tenantId) {
      params.set('tenantId', scope.tenantId);
    }
    if (!params.get('venueId') && scope.venueId) {
      params.set('venueId', scope.venueId);
    }
    const query = params.toString();
    return query ? `/menu?${query}` : '/menu';
  };

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
      return;
    }
    navigate(buildMenuFallbackUrl());
  };

  const handleUpload = async (file: File) => {
    setUploadError(null);
    setIsUploading(true);
    try {
      const result = await uploadMenuImage(scope, file);
      setImageKey(result.key);
      setImageUrl(result.url);
    } catch {
      setUploadError("Rasmni yuklab bo'lmadi.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async () => {
    setSubmitAttempted(true);
    if (!canSubmit) {
      return;
    }
    if (!tenantCode && !tenantId) {
      setError('Tenant code yoki ID talab qilinadi.');
      return;
    }
    if (!venueId) {
      setError('Venue ID talab qilinadi.');
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await createMenuItem(scope, {
        name: name.trim(),
        categoryId,
        imageKey: imageKey || undefined,
        imageUrl: imageKey ? undefined : imageUrl,
        description: description.trim() ? description.trim() : undefined,
        price: price.trim() ? Number(price) : undefined,
        isActive,
        sortOrder: Number(sortOrder),
      });
      navigate(buildMenuUrl(categoryId));
    } catch (err) {
      const message =
        err instanceof HttpError && err.status === 401
          ? "Ruxsat yo'q. Tokenni tekshiring."
          : "Taomni saqlab bo'lmadi.";
      setError(message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AdminLayout title="Yangi taom">
      <div style={{ display: 'grid', gap: '16px', maxWidth: '760px' }}>
        <Card>
          <div style={{ display: 'grid', gap: '12px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <Button variant="ghost" size="sm" leftIcon={<ArrowLeftIcon />} onClick={handleBack}>
                Orqaga
              </Button>
              <div style={{ display: 'grid', gap: '4px', minWidth: 0, textAlign: 'left' }}>
                <h2 className="ui-card__title">Yangi taom</h2>
                <p className="ui-muted">Menyuga yangi taom qo'shing.</p>
              </div>
            </div>
            {error && <div className="ui-error">{error}</div>}
            <Input
              label="Nomi"
              placeholder="Masalan: Lagman"
              value={name}
              onChange={(event) => setName(event.target.value)}
              onBlur={() => setNameTouched(true)}
              errorText={showNameError ? nameError ?? undefined : undefined}
            />
            <div className="ui-field">
              <label className="ui-label" htmlFor="menu-item-category">
                Kategoriya
              </label>
              {isLoadingCategories && (
                <div style={{ marginBottom: '8px' }}>
                  <Skeleton height={36} />
                </div>
              )}
              <select
                id="menu-item-category"
                className="ui-input"
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
                disabled={isLoadingCategories || categories.length === 0}
              >
                <option value="">
                  {isLoadingCategories ? 'Yuklanmoqda...' : 'Tanlang'}
                </option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
              {categoryError && <div className="ui-error">{categoryError}</div>}
            </div>
            <div className="ui-field">
              <label className="ui-label" htmlFor="menu-item-image">
                Rasm
              </label>
              <input
                id="menu-item-image"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) {
                    void handleUpload(file);
                  }
                }}
              />
              {imageError && <div className="ui-error">{imageError}</div>}
              {uploadError && <div className="ui-error">{uploadError}</div>}
              {isUploading && <div className="ui-muted">Rasm yuklanmoqda...</div>}
              <div style={{ marginTop: '8px' }}>
                <img
                  src={resolvedImageUrl}
                  alt="Preview"
                  loading="lazy"
                  onError={(event) => {
                    event.currentTarget.onerror = null;
                    event.currentTarget.src = '/placeholder.png';
                  }}
                  style={{
                    width: '120px',
                    height: '120px',
                    objectFit: 'cover',
                    borderRadius: '8px',
                    border: '1px solid var(--ui-border)',
                  }}
                />
              </div>
            </div>
            <Input
              label="Tavsif"
              placeholder="Masalan: Qo'shimcha ziravorlar bilan"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
            <Input
              label="Narx"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              onBlur={() => setPriceTouched(true)}
              errorText={showPriceError ? priceError ?? undefined : undefined}
            />
            <Input
              label="Tartib"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={sortOrder}
              onChange={(event) => setSortOrder(event.target.value)}
              onBlur={() => setOrderTouched(true)}
              errorText={showOrderError ? orderError ?? undefined : undefined}
            />
            <div className="ui-field">
              <label className="ui-label" htmlFor="menu-item-status">
                Holat
              </label>
              <select
                id="menu-item-status"
                className="ui-input"
                value={isActive ? 'active' : 'hidden'}
                onChange={(event) => setIsActive(event.target.value === 'active')}
              >
                <option value="active">Aktiv</option>
                <option value="hidden">Yashirin</option>
              </select>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '8px',
                flexWrap: 'wrap',
              }}
            >
              <Button
                variant="ghost"
                onClick={() => navigate(buildMenuUrl(categoryId))}
                disabled={isSaving || isUploading}
              >
                Bekor qilish
              </Button>
              <Button
                onClick={handleSubmit}
                loading={isSaving || isUploading}
                disabled={!canSubmit}
              >
                Saqlash
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </AdminLayout>
  );
};

export default CreateItemPage;
