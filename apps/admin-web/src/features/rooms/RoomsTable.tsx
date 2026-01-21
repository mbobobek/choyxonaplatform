import Button from '../../components/ui/Button';
import EmptyState from '../../components/ui/EmptyState';
import Skeleton from '../../components/ui/Skeleton';
import { Table, TBody, TD, TH, THead, TR } from '../../components/ui/Table';
import type { Room } from './types';

const iconProps = {
  width: 16,
  height: 16,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

const EyeIcon = () => (
  <svg aria-hidden="true" {...iconProps}>
    <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const DownloadIcon = () => (
  <svg aria-hidden="true" {...iconProps}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <path d="M7 10l5 5 5-5" />
    <path d="M12 15V3" />
  </svg>
);

const PrinterIcon = () => (
  <svg aria-hidden="true" {...iconProps}>
    <path d="M6 9V2h12v7" />
    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
    <path d="M6 14h12v8H6z" />
  </svg>
);

export interface RoomsTableProps {
  rooms: Room[];
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onCreate: () => void;
  onEdit: (room: Room) => void;
  onDelete: (room: Room) => void;
  onPreviewQr: (room: Room) => void;
  onDownloadQr: (room: Room) => void;
  onPrintQr: (room: Room) => void;
}

const RoomsTable = ({
  rooms,
  isLoading,
  error,
  onRetry,
  onCreate,
  onEdit,
  onDelete,
  onPreviewQr,
  onDownloadQr,
  onPrintQr,
}: RoomsTableProps) => {
  if (isLoading) {
    return (
      <div style={{ display: 'grid', gap: '12px' }}>
        {[0, 1, 2].map((item) => (
          <Skeleton key={item} height={48} />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h3 className="ui-card__title">Xatolik</h3>
          <p className="ui-error">{error}</p>
        </div>
        <Button onClick={onRetry}>Qayta urinish</Button>
      </div>
    );
  }

  if (rooms.length === 0) {
    return (
      <div style={{ minHeight: '220px', display: 'grid', placeItems: 'center' }}>
        <EmptyState
          title="Hozircha ma'lumot yo'q"
          description="Yangi xona qo'shish uchun yuqoridagi tugmani bosing."
          action={<Button onClick={onCreate}>Yangi xona</Button>}
        />
      </div>
    );
  }

  return (
    <Table rowActions>
      <THead>
        <TR>
          <TH>Xona nomi</TH>
          <TH>Stollar</TH>
          <TH>Holat</TH>
          <TH actions>QR</TH>
          <TH actions>Amallar</TH>
        </TR>
      </THead>
      <TBody>
        {rooms.map((room) => (
          <TR key={room.id}>
            <TD>{room.name || '-'}</TD>
            <TD>
              {typeof room.seatCount === 'number' ? room.seatCount : 1}
            </TD>
            <TD>{room.statusLabel}</TD>
            <TD actions>
              <div
                className="flex items-center gap-2 whitespace-nowrap"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  whiteSpace: 'nowrap',
                }}
              >
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onPreviewQr(room)}
                  aria-label="Ko'rish"
                  title="Ko'rish"
                  style={{ width: 32, height: 32, padding: 0, justifyContent: 'center' }}
                >
                  <EyeIcon />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onDownloadQr(room)}
                  aria-label="Yuklab olish"
                  title="Yuklab olish"
                  style={{ width: 32, height: 32, padding: 0, justifyContent: 'center' }}
                >
                  <DownloadIcon />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onPrintQr(room)}
                  aria-label="Chop etish"
                  title="Chop etish"
                  style={{ width: 32, height: 32, padding: 0, justifyContent: 'center' }}
                >
                  <PrinterIcon />
                </Button>
              </div>
            </TD>
            <TD actions>
              <div style={{ display: 'flex', gap: '8px' }}>
                <Button size="sm" variant="ghost" onClick={() => onEdit(room)}>
                  Tahrirlash
                </Button>
                <Button size="sm" variant="destructive" onClick={() => onDelete(room)}>
                  O'chirish
                </Button>
              </div>
            </TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
};

export default RoomsTable;
