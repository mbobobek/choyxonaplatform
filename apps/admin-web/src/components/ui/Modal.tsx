import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import Button from './Button';
import { cx } from './utils';

export interface ModalProps {
  open: boolean;
  title?: string;
  children?: React.ReactNode;
  onClose: () => void;
  onConfirm?: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmLoading?: boolean;
  destructive?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

const Modal: React.FC<ModalProps> = ({
  open,
  title,
  children,
  onClose,
  onConfirm,
  confirmLabel,
  cancelLabel,
  confirmLoading,
  destructive,
  size = 'md',
}) => {
  const { t } = useTranslation();
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => previous?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') {
    return null;
  }

  const confirmText = confirmLabel ?? t('modal.confirm');
  const cancelText = cancelLabel ?? t('modal.cancel');
  const showActions = Boolean(onConfirm || confirmLabel);
  const handleConfirm = onConfirm ?? onClose;

  return createPortal(
    <div className="ui-modal" role="presentation">
      <button
        type="button"
        className="ui-modal__backdrop"
        onClick={onClose}
        aria-label={t('modal.close')}
      />
      <div
        className={cx('ui-modal__panel', `ui-modal__panel--${size}`)}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={!title ? t('modal.ariaLabel') : undefined}
      >
        <div className="ui-modal__header">
          {title && (
            <h2 id={titleId} className="ui-modal__title">
              {title}
            </h2>
          )}
          <button
            type="button"
            className="ui-modal__close"
            onClick={onClose}
            aria-label={t('modal.close')}
            ref={closeRef}
          >
            <span className="ui-icon-close" aria-hidden="true" />
          </button>
        </div>
        <div className="ui-modal__body">{children}</div>
        {showActions && (
          <div className="ui-modal__actions">
            <Button variant="ghost" onClick={onClose}>
              {cancelText}
            </Button>
            <Button
              variant={destructive ? 'destructive' : 'primary'}
              onClick={handleConfirm}
              loading={confirmLoading}
            >
              {confirmText}
            </Button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export default Modal;
