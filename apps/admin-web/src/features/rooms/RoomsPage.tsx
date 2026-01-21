import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { HttpError } from '../../api/http';
import AdminLayout from '../../components/layout/AdminLayout';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import { createRoom, deleteRoom, listRooms, updateRoom } from './api';
import ConfirmDeleteModal from './ConfirmDeleteModal';
import RoomFormModal from './RoomFormModal';
import RoomQrModal from './RoomQrModal';
import RoomsTable from './RoomsTable';
import { buildScopeQuery, getScope } from './scope';
import type { Room } from './types';
import { buildRoomCustomerUrl, downloadRoomQrPng, getRoomQrFilename } from './qr';
const RoomsPage = () => {
  const navigate = useNavigate();
  const scope = useMemo(() => getScope(), []);
  const { tenantCode, tenantId, venueId } = scope;
  const [rooms, setRooms] = useState<Room[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Room | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [qrRoom, setQrRoom] = useState<Room | null>(null);
  useEffect(() => {
    if (!notice) {
      return;
    }
    const timer = window.setTimeout(() => setNotice(null), 2500);
    return () => window.clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    let isActive = true;
    const controller = new AbortController();
    const fetchRooms = async () => {
      setIsLoading(true);
      setError(null);

      if (!tenantCode && !tenantId) {
        setRooms([]);
        setIsLoading(false);
        setError('Tenant code yoki ID talab qilinadi.');
        if (import.meta.env.DEV) {
          console.error('Missing tenantCode or tenantId for rooms list');
        }
        return;
      }
      try {
        const data = await listRooms(scope, { signal: controller.signal });
        if (!isActive) {
          return;
        }
        setRooms(data);
      } catch (err) {
        if (!isActive || controller.signal.aborted) {
          return;
        }
        setRooms([]);
        const message =
          err instanceof HttpError && err.status === 401
            ? "Ruxsat yo'q. Tokenni tekshiring."
            : "Xonalarni yuklab bo'lmadi.";
        setError(message);
        if (import.meta.env.DEV) {
          console.error('Rooms fetch failed', err);
        }
      } finally {
        if (isActive && !controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };
    fetchRooms();
    return () => {
      isActive = false;
      controller.abort();
    };
  }, [tenantCode, tenantId, venueId, requestId, scope]);
  const handleRetry = () => setRequestId((prev) => prev + 1);
  const openCreate = () => {
    setFormMode('create');
    setEditingRoom(null);
    setFormOpen(true);
  };
  const openEdit = (room: Room) => {
    setFormMode('edit');
    setEditingRoom(room);
    setFormOpen(true);
  };
  const closeForm = () => {
    if (!isSaving) {
      setFormOpen(false);
    }
  };
  const handleSubmit = async (name: string, seatCount: number) => {
    if (!tenantCode && !tenantId) {
      setError('Tenant code yoki ID talab qilinadi.');
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      if (formMode === 'create') {
        await createRoom(scope, { name, venueId, seatCount });
        setNotice("Xona muvaffaqiyatli qo'shildi.");
      } else if (editingRoom) {
        await updateRoom(scope, editingRoom.id, { name, seatCount });
        setNotice('Xona yangilandi.');
      }
      setFormOpen(false);
      setRequestId((prev) => prev + 1);
    } catch (err) {
      const message =
        err instanceof HttpError && err.status === 401
          ? "Ruxsat yo'q. Tokenni tekshiring."
          : "Xonani saqlab bo'lmadi.";
      setError(message);
      if (import.meta.env.DEV) {
        console.error('Room save failed', err);
      }
    } finally {
      setIsSaving(false);
    }
  };
  const handleDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    if (!tenantCode && !tenantId) {
      setError('Tenant code yoki ID talab qilinadi.');
      return;
    }
    setIsDeleting(true);
    setError(null);
    try {
      await deleteRoom(scope, deleteTarget.id);
      setNotice("Xona o'chirildi.");
      setDeleteTarget(null);
      setRequestId((prev) => prev + 1);
    } catch (err) {
      const message =
        err instanceof HttpError && err.status === 401
          ? "Ruxsat yo'q. Tokenni tekshiring."
          : "Xonani o'chirib bo'lmadi.";
      setError(message);
      if (import.meta.env.DEV) {
        console.error('Room delete failed', err);
      }
    } finally {
      setIsDeleting(false);
    }
  };
  const handlePreviewQr = (room: Room) => setQrRoom(room);
  const handleDownloadQr = async (room: Room) => {
    try {
      if (!room.publicCode) {
        return;
      }
      const url = buildRoomCustomerUrl(scope, room.publicCode);
      const filename = getRoomQrFilename(room.name ?? undefined, room.id);
      await downloadRoomQrPng(url, filename);
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Room QR download failed', err);
      }
    }
  };
  const handlePrintQr = (room: Room) => {
    const query = buildScopeQuery(scope);
    navigate(`/rooms/${room.id}/qr/print${query}`);
  };

  return (
    <AdminLayout title="Xonalar" actions={<Button size="sm" onClick={openCreate}>Yangi xona</Button>}>
      <PageHeader title="Xonalar" description="Choyxonadagi xonalar ro'yxati va boshqaruvi." />
      {notice && (
        <Card>
          <div style={{ color: 'var(--ui-success)', fontWeight: 600 }}>
            {notice}
          </div>
        </Card>
      )}
      <Card>
        <RoomsTable
          rooms={rooms}
          isLoading={isLoading}
          error={error}
          onRetry={handleRetry}
          onCreate={openCreate}
          onEdit={openEdit}
          onDelete={(room) => setDeleteTarget(room)}
          onPreviewQr={handlePreviewQr}
          onDownloadQr={handleDownloadQr}
          onPrintQr={handlePrintQr}
        />
      </Card>
      <RoomFormModal
        open={formOpen}
        mode={formMode}
        initialName={editingRoom?.name}
        initialSeatCount={editingRoom?.seatCount ?? 1}
        isSubmitting={isSaving}
        onClose={closeForm}
        onSubmit={handleSubmit}
      />
      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        roomName={deleteTarget?.name}
        isDeleting={isDeleting}
        onCancel={() => !isDeleting && setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
      <RoomQrModal
        open={Boolean(qrRoom)}
        room={qrRoom}
        scope={scope}
        onClose={() => setQrRoom(null)}
        onPrint={(room) => {
          setQrRoom(null);
          handlePrintQr(room);
        }}
      />
    </AdminLayout>
  );
};
export default RoomsPage;
