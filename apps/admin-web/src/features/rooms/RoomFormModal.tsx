import { useEffect, useState } from 'react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';

export interface RoomFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialName?: string;
  initialSeatCount?: number | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (name: string, seatCount: number) => void | Promise<void>;
}

const getNameError = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'Xona nomi kiriting.';
  }
  if (trimmed.length < 2) {
    return "Xona nomi kamida 2 ta belgi bo'lishi kerak.";
  }
  if (trimmed.length > 50) {
    return 'Xona nomi 50 ta belgidan oshmasligi kerak.';
  }
  return null;
};

const normalizeSeatCount = (value?: number | null) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '1';
  }
  const rounded = Math.round(value);
  const clamped = Math.min(6, Math.max(1, rounded));
  return String(clamped);
};

const getSeatCountError = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'Stollar sonini kiriting.';
  }
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed)) {
    return "Stollar soni butun son bo'lishi kerak.";
  }
  if (parsed < 1 || parsed > 6) {
    return "Stollar soni 1 dan 6 gacha bo'lishi kerak.";
  }
  return null;
};

const RoomFormModal = ({
  open,
  mode,
  initialName,
  initialSeatCount,
  isSubmitting = false,
  onClose,
  onSubmit,
}: RoomFormModalProps) => {
  const [name, setName] = useState(initialName ?? '');
  const [seatCount, setSeatCount] = useState('1');
  const [nameTouched, setNameTouched] = useState(false);
  const [seatTouched, setSeatTouched] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setName(initialName ?? '');
    setSeatCount(normalizeSeatCount(initialSeatCount));
    setNameTouched(false);
    setSeatTouched(false);
    setSubmitAttempted(false);
  }, [open, initialName, initialSeatCount]);

  const nameError = getNameError(name);
  const seatError = getSeatCountError(seatCount);
  const showNameError = submitAttempted || nameTouched;
  const showSeatError = submitAttempted || seatTouched;
  const errorText = showNameError ? nameError : null;
  const seatErrorText = showSeatError ? seatError : null;
  const canSubmit = !nameError && !seatError && !isSubmitting;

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
    await onSubmit(name.trim(), Number(seatCount));
  };

  return (
    <Modal
      open={open}
      title={mode === 'create' ? 'Yangi xona' : 'Xonani tahrirlash'}
      onClose={handleClose}
    >
      <Input
        label="Xona nomi"
        placeholder="Masalan: VIP xona"
        value={name}
        onChange={(event) => setName(event.target.value)}
        onBlur={() => setNameTouched(true)}
        errorText={errorText ?? undefined}
      />
      <Input
        label="Stollar soni"
        helperText="Bitta xona odatda bitta stolga teng. Katta xonalar uchun ko'paytirish mumkin."
        type="number"
        min={1}
        max={6}
        step={1}
        inputMode="numeric"
        value={seatCount}
        onChange={(event) => setSeatCount(event.target.value)}
        onBlur={() => setSeatTouched(true)}
        errorText={seatErrorText ?? undefined}
      />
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

export default RoomFormModal;
