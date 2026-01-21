import * as QRCode from 'qrcode';
import type { Scope } from './scope';

const getCustomerBaseUrl = () => {
  const envUrl = import.meta.env.VITE_CUSTOMER_URL;
  const trimmed = typeof envUrl === 'string' ? envUrl.trim() : '';
  const base = trimmed || `${window.location.origin}/customer`;
  return base.endsWith('/') ? base.slice(0, -1) : base;
};

export const buildRoomCustomerUrl = (scope: Scope, publicCode: string) => {
  const base = getCustomerBaseUrl();
  const path = `${base}/room/${encodeURIComponent(publicCode)}`;
  const url = new URL(path, window.location.origin);
  if (scope.tenantCode) {
    url.searchParams.set('tenantCode', scope.tenantCode);
  }
  return url.toString();
};

export const sanitizeFilename = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');

export const getRoomQrFilename = (roomName: string | undefined, roomId: string) => {
  const safeName = sanitizeFilename(roomName ?? '');
  if (safeName) {
    return `room-${safeName}.png`;
  }
  if (roomId) {
    return `room-${roomId}.png`;
  }
  return 'room-qr.png';
};

export const renderQrToCanvas = async (
  canvas: HTMLCanvasElement,
  value: string,
  size = 240
) => {
  await QRCode.toCanvas(canvas, value, {
    width: size,
    margin: 1,
    errorCorrectionLevel: 'M',
  });
};

export const createQrDataUrl = async (value: string, size = 512) =>
  QRCode.toDataURL(value, {
    width: size,
    margin: 1,
    errorCorrectionLevel: 'M',
  });

const triggerDownload = (dataUrl: string, filename: string) => {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
};

export const downloadRoomQrPng = async (value: string, filename: string) => {
  const dataUrl = await createQrDataUrl(value);
  triggerDownload(dataUrl, filename);
};
