import { useEffect, useState } from 'react';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Modal from '../components/ui/Modal';

export interface MenuCategoryFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialName?: string;
  initialSortOrder?: number | null;
  initialIsActive?: boolean | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (values: {
    name: string;
    sortOrder: number;
    isActive: boolean;
  }) => void | Promise<void>;
}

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
    return 'Kategoriya nomi kamida 2 ta belgi bo\'lishi kerak.';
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
    return 'Tartib 0 yoki undan katta butun son bo\'lishi kerak.';
  }
  return null;
};

const MenuCategoryFormModal = ({
  open,
  mode,
  initialName,
  initialSortOrder,
  initialIsActive,
  isSubmitting = false,
  onClose,
  onSubmit,
}: MenuCategoryFormModalProps) => {
  const [name, setName] = useState(initialName ?? '');
  const [sortOrder, setSortOrder] = useState('0');
  const [isActive, setIsActive] = useState(true);
  const [nameTouched, setNameTouched] = useState(false);
  const [orderTouched, setOrderTouched] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setName(initialName ?? '');
    setSortOrder(normalizeSortOrder(initialSortOrder));
    setIsActive(initialIsActive ?? true);
    setNameTouched(false);
    setOrderTouched(false);
    setSubmitAttempted(false);
  }, [open, initialName, initialSortOrder, initialIsActive]);

  const nameError = getNameError(name);
  const orderError = getSortOrderError(sortOrder);
  const showNameError = submitAttempted || nameTouched;
  const showOrderError = submitAttempted || orderTouched;
  const canSubmit = !nameError && !orderError && !isSubmitting;

  const handleClose = () => {
    if (!isSubmitting) {
      onClose();
    }
  };

  const handleSubmit = async () => {
    setSubmitAttempted(true);
    if (!canSubmit) {
      return;
    }
    await onSubmit({
      name: name.trim(),
      sortOrder: Number(sortOrder),
      isActive,
    });
  };

  return (
    <Modal
      open={open}
      title={mode === 'create' ? 'Yangi kategoriya' : 'Kategoriyani tahrirlash'}
      onClose={handleClose}
    >
      <Input
        label="Nomi"
        placeholder="Masalan: Choylar"
        value={name}
        onChange={(event) => setName(event.target.value)}
        onBlur={() => setNameTouched(true)}
        errorText={showNameError ? nameError ?? undefined : undefined}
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
      <div className="ui-modal__actions">
        <Button variant="ghost" onClick={handleClose}>
          Bekor qilish
        </Button>
        <Button onClick={handleSubmit} loading={isSubmitting} disabled={!canSubmit}>
          Saqlash
        </Button>
      </div>
    </Modal>
  );
};

export default MenuCategoryFormModal;
