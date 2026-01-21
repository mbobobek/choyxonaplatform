import { useEffect, useState } from 'react';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Modal from '../components/ui/Modal';
import type { MenuCategory, MenuItem } from '../api/menu';
import { resolveAssetUrl } from '../utils/resolveAssetUrl';

export interface MenuItemFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  categories: MenuCategory[];
  initialItem?: MenuItem | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onUpload: (file: File) => Promise<{ key: string; url: string }>;
  onSubmit: (values: {
    name: string;
    categoryId: string;
    imageKey?: string;
    imageUrl: string;
    description?: string;
    price?: number;
    isActive: boolean;
    sortOrder: number;
  }) => void | Promise<void>;
}

const normalizeSortOrder = (value?: number | null) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '0';
  }
  return String(Math.max(0, Math.round(value)));
};

const normalizePrice = (value?: number | null) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '';
  }
  return String(Math.max(0, Math.round(value)));
};

const getNameError = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'Taom nomini kiriting.';
  }
  if (trimmed.length < 2) {
    return 'Taom nomi kamida 2 ta belgi bo\'lishi kerak.';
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
    return 'Tartib 0 yoki undan katta butun son bo\'lishi kerak.';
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

const MenuItemFormModal = ({
  open,
  mode,
  categories,
  initialItem,
  isSubmitting = false,
  onClose,
  onUpload,
  onSubmit,
}: MenuItemFormModalProps) => {
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [imageKey, setImageKey] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [isActive, setIsActive] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [nameTouched, setNameTouched] = useState(false);
  const [orderTouched, setOrderTouched] = useState(false);
  const [priceTouched, setPriceTouched] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setName(initialItem?.name ?? '');
    setCategoryId(initialItem?.categoryId ?? categories[0]?.id ?? '');
    setImageKey(initialItem?.imageKey ?? '');
    setImageUrl(initialItem?.imageUrl ?? '');
    setDescription(initialItem?.description ?? '');
    setPrice(normalizePrice(initialItem?.price ?? null));
    setSortOrder(normalizeSortOrder(initialItem?.sortOrder ?? null));
    setIsActive(initialItem?.isActive ?? true);
    setIsUploading(false);
    setUploadError(null);
    setSubmitAttempted(false);
    setNameTouched(false);
    setOrderTouched(false);
    setPriceTouched(false);
  }, [open, initialItem, categories]);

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
    !isSubmitting &&
    !isUploading;

  const handleClose = () => {
    if (!isSubmitting && !isUploading) {
      onClose();
    }
  };

  const handleUpload = async (file: File) => {
    setUploadError(null);
    setIsUploading(true);
    try {
      const result = await onUpload(file);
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
    await onSubmit({
      name: name.trim(),
      categoryId,
      imageKey: imageKey || undefined,
      imageUrl,
      description: description.trim() ? description.trim() : undefined,
      price: price.trim() ? Number(price) : undefined,
      isActive,
      sortOrder: Number(sortOrder),
    });
  };

  return (
    <Modal
      open={open}
      title={mode === 'create' ? 'Yangi taom' : 'Taomni tahrirlash'}
      onClose={handleClose}
    >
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
        <select
          id="menu-item-category"
          className="ui-input"
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
        >
          <option value="">Tanlang</option>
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
      <div className="ui-modal__actions">
        <Button variant="ghost" onClick={handleClose}>
          Bekor qilish
        </Button>
        <Button
          onClick={handleSubmit}
          loading={isSubmitting || isUploading}
          disabled={!canSubmit}
        >
          Saqlash
        </Button>
      </div>
    </Modal>
  );
};

export default MenuItemFormModal;
