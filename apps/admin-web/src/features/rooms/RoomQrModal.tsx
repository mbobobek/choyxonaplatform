import { useEffect, useMemo, useRef, useState } from 'react';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import type { Scope } from './scope';
import type { Room } from './types';
import {
  buildRoomCustomerUrl,
  downloadRoomQrPng,
  getRoomQrFilename,
  renderQrToCanvas,
} from './qr';

export interface RoomQrModalProps {
  open: boolean;
  room: Room | null;
  scope: Scope;
  onClose: () => void;
  onPrint: (room: Room) => void;
}

const RoomQrModal = ({ open, room, scope, onClose, onPrint }: RoomQrModalProps) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied'>('idle');
  const roomName = room?.name?.trim() || '-';
  const publicCode = room?.publicCode ?? '';
  const hasCode = Boolean(publicCode);
  const url = useMemo(
    () => (publicCode ? buildRoomCustomerUrl(scope, publicCode) : ''),
    [publicCode, scope]
  );

  useEffect(() => {
    if (!open || !room || !canvasRef.current || !hasCode) {
      return;
    }
    renderQrToCanvas(canvasRef.current, url, 240).catch((err) => {
      if (import.meta.env.DEV) {
        console.error('Failed to render QR', err);
      }
    });
  }, [open, room, url]);

  useEffect(() => {
    if (!open) {
      setCopyStatus('idle');
    }
  }, [open]);

  const handleCopy = async () => {
    if (!url) {
      return;
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = url;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        textarea.remove();
      }
      setCopyStatus('copied');
      window.setTimeout(() => setCopyStatus('idle'), 2000);
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Failed to copy URL', err);
      }
    }
  };

  const handleDownload = async () => {
    if (!room || !hasCode) {
      return;
    }
    try {
      const filename = getRoomQrFilename(room.name ?? undefined, room.id);
      await downloadRoomQrPng(url, filename);
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Failed to download QR', err);
      }
    }
  };

  return (
    <Modal open={open} title="Xona QR" onClose={onClose}>
      <div style={{ display: 'grid', gap: '16px' }}>
        <div style={{ fontWeight: 600 }}>{roomName}</div>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <canvas ref={canvasRef} width={240} height={240} />
        </div>
        {!hasCode && (
          <div className="ui-error" style={{ fontSize: '12px' }}>
            QR kod uchun publicCode topilmadi.
          </div>
        )}
        <div style={{ display: 'grid', gap: '8px' }}>
          <div className="ui-muted" style={{ fontSize: '12px' }}>
            URL
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <input
              className="ui-input"
              value={url}
              readOnly
              onFocus={(event) => event.target.select()}
              style={{ flex: 1, minWidth: '0' }}
            />
            <Button size="sm" variant="ghost" onClick={handleCopy} disabled={!hasCode}>
              Nusxa olish
            </Button>
          </div>
          {copyStatus === 'copied' && (
            <div className="ui-muted" style={{ fontSize: '12px' }}>
              Nusxa olindi
            </div>
          )}
        </div>
        <div className="ui-modal__actions">
          <Button variant="secondary" onClick={handleDownload} disabled={!hasCode}>
            Yuklab olish
          </Button>
          {room && (
            <Button variant="ghost" onClick={() => onPrint(room)}>
              Chop etish
            </Button>
          )}
          <Button onClick={onClose}>Yopish</Button>
        </div>
      </div>
    </Modal>
  );
};

export default RoomQrModal;
