import Modal from '../components/ui/Modal';

export interface MenuConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isLoading?: boolean;
  destructive?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

const MenuConfirmModal = ({
  open,
  title,
  message,
  confirmLabel = "O'chirish",
  cancelLabel = 'Bekor qilish',
  isLoading = false,
  destructive = true,
  onCancel,
  onConfirm,
}: MenuConfirmModalProps) => {
  return (
    <Modal
      open={open}
      title={title}
      onClose={onCancel}
      onConfirm={onConfirm}
      confirmLabel={confirmLabel}
      cancelLabel={cancelLabel}
      confirmLoading={isLoading}
      destructive={destructive}
    >
      <p>{message}</p>
    </Modal>
  );
};

export default MenuConfirmModal;
