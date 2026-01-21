import Modal from '../../components/ui/Modal';

export interface ConfirmDeleteModalProps {
  open: boolean;
  roomName?: string;
  isDeleting?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

const ConfirmDeleteModal = ({
  open,
  isDeleting = false,
  onCancel,
  onConfirm,
}: ConfirmDeleteModalProps) => {
  return (
    <Modal
      open={open}
      title="Xonani o'chirish?"
      onClose={onCancel}
      onConfirm={onConfirm}
      confirmLabel="O'chirish"
      cancelLabel="Bekor"
      confirmLoading={isDeleting}
      destructive
    >
      <p>Bu amal xonani o'chiradi. Davom etamizmi?</p>
    </Modal>
  );
};

export default ConfirmDeleteModal;
