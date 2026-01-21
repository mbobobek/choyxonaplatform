import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createMenuCategory } from '../api/menu';
import { HttpError } from '../api/http';
import AdminLayout from '../components/layout/AdminLayout';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Input from '../components/ui/Input';
import { buildScopeQuery, getScope } from '../features/rooms/scope';

const normalizeSortOrder = (value?: number | null) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '0';
  }
  return String(Math.max(0, Math.round(value)));
};

const getNameError = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'Kategoriya nomini kiriting.';
  }
  if (trimmed.length < 2) {
    return "Kategoriya nomi kamida 2 ta belgi bo'lishi kerak.";
  }
  if (trimmed.length > 80) {
    return 'Kategoriya nomi 80 ta belgidan oshmasligi kerak.';
  }
  return null;
};

const getSortOrderError = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'Tartib raqamini kiriting.';
  }
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < 0) {
    return "Tartib 0 yoki undan katta butun son bo'lishi kerak.";
  }
  return null;
};

const CreateCategoryPage = () => {
  const scope = useMemo(() => getScope(), []);
  const { tenantCode, tenantId, venueId } = scope;
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState(normalizeSortOrder(0));
  const [isActive, setIsActive] = useState(true);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [nameTouched, setNameTouched] = useState(false);
  const [orderTouched, setOrderTouched] = useState(false);

  useEffect(() => {
    if (!imageFile) {
      setImagePreview('');
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  const nameError = getNameError(name);
  const orderError = getSortOrderError(sortOrder);
  const showNameError = submitAttempted || nameTouched;
  const showOrderError = submitAttempted || orderTouched;
  const canSubmit = !nameError && !orderError && !isSaving;

  const buildMenuUrl = (categoryId?: string) => {
    const params = new URLSearchParams(buildScopeQuery(scope).slice(1));
    if (categoryId) {
      params.set('categoryId', categoryId);
    }
    const query = params.toString();
    return query ? `/menu?${query}` : '/menu';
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
      const created = await createMenuCategory(scope, {
        name: name.trim(),
        sortOrder: Number(sortOrder),
        isActive,
      });
      navigate(buildMenuUrl(created.id));
    } catch (err) {
      const message =
        err instanceof HttpError && err.status === 401
          ? "Ruxsat yo'q. Tokenni tekshiring."
          : 'Kategoriya saqlanmadi.';
      setError(message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AdminLayout title="Yangi kategoriya">
      <div style={{ display: 'grid', gap: '16px', maxWidth: '720px' }}>
        <Card>
          <div style={{ display: 'grid', gap: '12px' }}>
            <div>
              <h2 className="ui-card__title">Kategoriya yaratish</h2>
              <p className="ui-muted">Taomlar uchun yangi kategoriya qo'shing.</p>
            </div>
            {error && <div className="ui-error">{error}</div>}
            <Input
              label="Nomi"
              placeholder="Masalan: Choylar"
              value={name}
              onChange={(event) => setName(event.target.value)}
              onBlur={() => setNameTouched(true)}
              errorText={showNameError ? nameError ?? undefined : undefined}
            />
            <div className="ui-field">
              <label className="ui-label" htmlFor="menu-category-description">
                Tavsif
              </label>
              <textarea
                id="menu-category-description"
                className="ui-input"
                rows={3}
                placeholder="Ixtiyoriy"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </div>
            <div className="ui-field">
              <label className="ui-label" htmlFor="menu-category-image">
                Rasm
              </label>
              <input
                id="menu-category-image"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => setImageFile(event.target.files?.[0] ?? null)}
              />
              {imagePreview && (
                <div style={{ marginTop: '8px' }}>
                  <img
                    src={imagePreview}
                    alt="Preview"
                    style={{
                      width: '120px',
                      height: '120px',
                      objectFit: 'cover',
                      borderRadius: '8px',
                      border: '1px solid var(--ui-border)',
                    }}
                  />
                </div>
              )}
            </div>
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
              <label className="ui-label" htmlFor="menu-category-status">
                Holat
              </label>
              <select
                id="menu-category-status"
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
                onClick={() => navigate(buildMenuUrl())}
                disabled={isSaving}
              >
                Bekor qilish
              </Button>
              <Button onClick={handleSubmit} loading={isSaving} disabled={!canSubmit}>
                Saqlash
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </AdminLayout>
  );
};

export default CreateCategoryPage;
