import api from './axiosInstance';

export interface SeatResponse {
  id: number;
  eventId: string;
  section: string;
  row: number;
  col: number;
  ticketTypeId?: string | null;
  price: number;
  status: number; // 0 available, 1 held, 2 sold
  holdExpiresAt?: string | null;
}

export interface SeatMapResponse {
  eventId: string;
  seats: SeatResponse[];
}

export interface HoldSeatsRequest {
  eventId: string;
  seatIds: number[];
  ttlSeconds?: number;
}

export interface ReleaseSeatsRequest {
  seatIds: number[];
}

export interface GenerateSeatsPayload {
  section: string;
  startRow: number;
  rowCount: number;
  startCol: number;
  colCount: number;
  price: number;
  ticketTypeId?: string | null;
}

export interface GenerateSeatsResult {
  seatsCreated: number;
  seatsSkipped: number;
}

export async function fetchSeatMap(eventId: string): Promise<SeatMapResponse> {
  const res = await api.get(`/seats/event/${eventId}`);
  return res.data;
}

export async function holdSeats(payload: HoldSeatsRequest): Promise<SeatMapResponse> {
  const res = await api.post('/seats/hold', payload);
  return res.data;
}

export async function releaseSeats(eventId: string, payload: ReleaseSeatsRequest): Promise<SeatMapResponse> {
  const res = await api.post(`/seats/release?eventId=${eventId}`, payload);
  return res.data;
}

export async function generateSeats(eventId: string, payload: GenerateSeatsPayload): Promise<GenerateSeatsResult> {
  const res = await api.post(`/seats/event/${eventId}/generate`, payload);
  return res.data;
}

export interface DeleteSeatsRequest {
  seatIds: number[];
}

export async function deleteSeats(eventId: string, payload: DeleteSeatsRequest): Promise<{ message: string }> {
  const res = await api.delete(`/seats/event/${eventId}`, { data: payload });
  return res.data;
}

export async function deleteSeatsBySection(eventId: string, section: string): Promise<{ message: string }> {
  const res = await api.delete(`/seats/event/${eventId}/section/${encodeURIComponent(section)}`);
  return res.data;
}


