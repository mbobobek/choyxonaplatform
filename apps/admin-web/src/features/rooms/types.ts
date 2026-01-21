export interface RoomDTO {
  id: string;
  name?: string | null;
  publicCode?: string | null;
  venueId?: string | null;
  createdAt?: string;
  seatCount?: number | null;
  status?: string | null;
  isActive?: boolean | null;
}

export interface Room {
  id: string;
  name: string;
  publicCode?: string | null;
  venueId?: string | null;
  createdAt?: string;
  // TODO: persist seatCount in backend Room model; UI falls back to 1 for now.
  seatCount?: number | null;
  statusLabel: string;
}
