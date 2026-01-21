import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { requestJson } from '../../api/http';
import Button from '../../components/ui/Button';
import { listRooms } from './api';
import { buildScopeQuery, getScope } from './scope';
import { buildRoomCustomerUrl, createQrDataUrl } from './qr';
import type { Room } from './types';

const QR_SIZE = 420;

const iconProps = {
  width: 18,
  height: 18,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

const PrinterIcon = () => (
  <svg aria-hidden="true" {...iconProps}>
    <path d="M6 9V2h12v7" />
    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
    <path d="M6 14h12v8H6z" />
  </svg>
);

const ArrowLeftIcon = () => (
  <svg aria-hidden="true" {...iconProps}>
    <path d="M19 12H5" />
    <path d="M12 19l-7-7 7-7" />
  </svg>
);

const CameraIcon = () => (
  <svg aria-hidden="true" {...iconProps}>
    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4l2-2h6l2 2h4a2 2 0 0 1 2 2z" />
    <circle cx="12" cy="13" r="4" />
  </svg>
);

const QrIcon = () => (
  <svg aria-hidden="true" {...iconProps}>
    <rect x="3" y="3" width="7" height="7" />
    <rect x="14" y="3" width="7" height="7" />
    <rect x="3" y="14" width="7" height="7" />
    <path d="M14 14h3v3h-3z" />
    <path d="M17 17h4v4h-4z" />
  </svg>
);

const UtensilsIcon = () => (
  <svg aria-hidden="true" {...iconProps}>
    <path d="M4 3v7a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V3" />
    <path d="M8 3v7" />
    <path d="M14 3v18" />
    <path d="M18 3a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2V3z" />
  </svg>
);

interface SettingsVenue {
  id: string;
  name?: string | null;
}

interface SettingsResponse {
  venues?: SettingsVenue[];
}

const RoomQrPrintPage = () => {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const scope = useMemo(() => getScope(), []);
  const [room, setRoom] = useState<Room | null>(null);
  const [venueName, setVenueName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [qrPng, setQrPng] = useState('');
  const didAutoPrint = useRef(false);
  const roomsLink = `/rooms${buildScopeQuery(scope)}`;

  useEffect(() => {
    if (!roomId) {
      setError("Xona topilmadi. Room ID yo'q.");
      setIsLoading(false);
      return;
    }
    if (!scope.tenantCode && !scope.tenantId) {
      setError('Tenant code yoki ID talab qilinadi.');
      setIsLoading(false);
      return;
    }
    let isActive = true;
    const controller = new AbortController();

    const fetchVenueName = async (match: Room | null) => {
      const tenantParams = new URLSearchParams();
      if (scope.tenantCode) {
        tenantParams.set('tenantCode', scope.tenantCode);
      } else if (scope.tenantId) {
        tenantParams.set('tenantId', scope.tenantId);
      }
      if (!tenantParams.toString()) {
        return;
      }
      try {
        const response = await requestJson<SettingsResponse>(
          `/admin/settings?${tenantParams.toString()}`,
          { signal: controller.signal }
        );
        const venues = Array.isArray(response?.venues) ? response.venues : [];
        const targetVenueId = match?.venueId ?? scope.venueId;
        const matchedVenue =
          (targetVenueId
            ? venues.find((venue) => venue.id === targetVenueId)
            : null) ?? (venues.length === 1 ? venues[0] : null);
        const name = matchedVenue?.name?.trim();
        if (isActive && !controller.signal.aborted) {
          setVenueName(name || null);
        }
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error('Venue name fetch failed', err);
        }
      }
    };

    const fetchRoom = async () => {
      try {
        const data = await listRooms(scope, { signal: controller.signal });
        if (!isActive) {
          return;
        }
        const match = data.find((item) => item.id === roomId) ?? null;
        if (!match) {
          setError("Xona topilmadi. ID noto'g'ri bo'lishi mumkin.");
          setRoom(null);
        } else {
          setRoom(match);
        }
        void fetchVenueName(match);
      } catch (err) {
        if (!isActive || controller.signal.aborted) {
          return;
        }
        setError("Xonalar ro'yxatini yuklab bo'lmadi.");
        if (import.meta.env.DEV) {
          console.error('Room QR print fetch failed', err);
        }
      } finally {
        if (isActive && !controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    fetchRoom();

    return () => {
      isActive = false;
      controller.abort();
    };
  }, [roomId, scope]);

  const url = useMemo(() => {
    if (!room?.publicCode) {
      return '';
    }
    return buildRoomCustomerUrl(scope, room.publicCode);
  }, [room, scope]);

  useEffect(() => {
    let isActive = true;
    if (!room?.publicCode || !url) {
      setQrPng('');
      return;
    }
    setQrPng('');
    createQrDataUrl(url, QR_SIZE)
      .then((dataUrl) => {
        if (isActive) {
          setQrPng(dataUrl);
        }
      })
      .catch((err) => {
        if (import.meta.env.DEV) {
          console.error('Failed to render QR for print', err);
        }
        if (isActive) {
          setQrPng('');
        }
      });
    return () => {
      isActive = false;
    };
  }, [room, url]);

  useEffect(() => {
    if (!qrPng || didAutoPrint.current) {
      return;
    }
    didAutoPrint.current = true;
    const timeout = window.setTimeout(() => {
      try {
        window.print();
      } catch {
        // ignore print errors
      }
    }, 600);
    return () => window.clearTimeout(timeout);
  }, [qrPng]);

  const showQr = !isLoading && !error && room && room.publicCode;
  const venueTitle = venueName?.trim() || 'Choyxona';

  return (
    <div className="room-qr-print">
      <style>
        {`
          .room-qr-print {
            min-height: 100vh;
            background: #f6f5f2;
            color: #111;
            padding: 32px 24px 48px;
            box-sizing: border-box;
          }
          .room-qr-print__actionbar {
            position: sticky;
            top: 16px;
            z-index: 10;
            display: flex;
            justify-content: flex-end;
            gap: 12px;
            margin-bottom: 20px;
          }
          .room-qr-print__actiongroup {
            display: flex;
            align-items: center;
            gap: 8px;
            background: #fff;
            border: 1px solid #e7e4db;
            padding: 8px 12px;
            border-radius: 999px;
            box-shadow: 0 12px 30px rgba(17, 17, 17, 0.08);
          }
          .room-qr-print__hint {
            font-size: 12px;
            color: #6b6b6b;
            margin-left: 6px;
          }
          .room-qr-print__sheet {
            max-width: 800px;
            margin: 0 auto;
            display: grid;
            gap: 28px;
            text-align: center;
            background: #fff;
            border-radius: 20px;
            padding: 32px 28px 40px;
            box-shadow: 0 18px 45px rgba(17, 17, 17, 0.08);
          }
          .room-qr-print__venue {
            font-size: 38px;
            font-weight: 700;
            letter-spacing: -0.5px;
          }
          .room-qr-print__room {
            font-size: 28px;
            font-weight: 600;
            color: #2b2b2b;
          }
          .room-qr-print__qr {
            display: flex;
            justify-content: center;
          }
          .room-qr-print__qr-frame {
            border-radius: 18px;
            border: 1px solid #eee;
            padding: 16px;
            background: #fff;
          }
          .room-qr-print__qr-image {
            width: min(360px, 80vw);
            height: auto;
            display: block;
          }
          .room-qr-print__qr-placeholder {
            padding: 24px 28px;
            font-weight: 600;
            color: #6b6b6b;
          }
          .room-qr-print__instruction {
            background: #f4f2ed;
            border-radius: 16px;
            padding: 20px;
            display: grid;
            gap: 16px;
          }
          .room-qr-print__instruction-title {
            font-size: 22px;
            font-weight: 700;
          }
          .room-qr-print__steps {
            display: flex;
            gap: 12px;
            justify-content: center;
            flex-wrap: wrap;
          }
          .room-qr-print__step {
            flex: 1 1 160px;
            min-width: 160px;
            display: grid;
            gap: 8px;
            align-items: center;
            justify-items: center;
            padding: 14px 12px;
            background: #fff;
            border-radius: 14px;
            border: 1px solid #ebe7df;
          }
          .room-qr-print__step-icon {
            width: 44px;
            height: 44px;
            border-radius: 999px;
            background: #111;
            color: #fff;
            display: grid;
            place-items: center;
          }
          .room-qr-print__step-text {
            font-size: 15px;
            font-weight: 600;
          }
          @media print {
            .room-qr-print {
              padding: 0;
              background: #fff;
            }
            .room-qr-print__actionbar {
              display: none;
            }
            .room-qr-print__status {
              display: none;
            }
            .room-qr-print__sheet {
              box-shadow: none;
              border-radius: 0;
              padding: 0;
            }
            .room-qr-print__instruction {
              background: #fff;
              border: 1px solid #e5e5e5;
            }
            .room-qr-print__qr-frame {
              border: none;
              padding: 0;
            }
            .room-qr-print__qr-image {
              width: 420px;
            }
            .room-qr-print__qr-placeholder {
              display: none;
            }
            .room-qr-print__venue {
              font-size: 42px;
            }
            .room-qr-print__room {
              font-size: 30px;
            }
          }
          @media (max-width: 640px) {
            .room-qr-print__actionbar {
              position: static;
              justify-content: center;
              flex-direction: column;
              align-items: center;
            }
            .room-qr-print__actiongroup {
              flex-wrap: wrap;
              justify-content: center;
            }
            .room-qr-print__venue {
              font-size: 32px;
            }
            .room-qr-print__room {
              font-size: 22px;
            }
            .room-qr-print__step {
              min-width: 140px;
            }
          }
        `}
      </style>
      <div className="room-qr-print__actionbar">
        <div className="room-qr-print__actiongroup">
          <Button
            size="sm"
            variant="primary"
            leftIcon={<PrinterIcon />}
            onClick={() => window.print()}
            aria-label="Chop etish"
            title="Chop etish"
          >
            Chop etish
          </Button>
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<ArrowLeftIcon />}
            onClick={() => navigate(roomsLink)}
            aria-label="Orqaga"
            title="Orqaga"
          >
            Orqaga
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              if (url) {
                window.open(url, '_blank', 'noopener,noreferrer');
              }
            }}
            aria-label="Test qilish"
            title="Test qilish"
            disabled={!url}
          >
            Test qilish
          </Button>
          <span className="room-qr-print__hint">Ctrl+P</span>
        </div>
      </div>
      <div className="room-qr-print__sheet">
        {isLoading && (
          <div className="room-qr-print__status ui-muted">Yuklanmoqda...</div>
        )}
        {!isLoading && error && (
          <div className="room-qr-print__status">
            <div style={{ fontWeight: 600 }}>Xatolik</div>
            <div className="ui-error">{error}</div>
          </div>
        )}
        {!isLoading && !error && room && !room.publicCode && (
          <div className="room-qr-print__status">
            <div style={{ fontWeight: 600 }}>Xatolik</div>
            <div className="ui-error">PublicCode topilmadi.</div>
          </div>
        )}
        {showQr && (
          <>
            <div>
              <div className="room-qr-print__venue">{venueTitle}</div>
              <div className="room-qr-print__room">
                {room.name?.trim() || 'Xona'}
              </div>
            </div>
            <div className="room-qr-print__qr">
              <div className="room-qr-print__qr-frame">
                {qrPng ? (
                  <img
                    src={qrPng}
                    alt="Room QR"
                    className="room-qr-print__qr-image"
                  />
                ) : (
                  <div className="room-qr-print__qr-placeholder">
                    QR yuklanmoqda...
                  </div>
                )}
              </div>
            </div>
            <div className="room-qr-print__instruction">
              <div className="room-qr-print__instruction-title">
                Telefon kamerasi bilan QR ni skaner qiling
              </div>
              <div className="room-qr-print__steps">
                <div className="room-qr-print__step">
                  <span className="room-qr-print__step-icon">
                    <CameraIcon />
                  </span>
                  <span className="room-qr-print__step-text">
                    Kamerani oching
                  </span>
                </div>
                <div className="room-qr-print__step">
                  <span className="room-qr-print__step-icon">
                    <QrIcon />
                  </span>
                  <span className="room-qr-print__step-text">
                    QR ni skaner qiling
                  </span>
                </div>
                <div className="room-qr-print__step">
                  <span className="room-qr-print__step-icon">
                    <UtensilsIcon />
                  </span>
                  <span className="room-qr-print__step-text">
                    Menyudan zakaz bering
                  </span>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default RoomQrPrintPage;
