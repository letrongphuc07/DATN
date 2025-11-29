import axios from './axiosInstance';
import { TicketType } from '../types';

export type TicketTypeCreatePayload = {
  name: string;
  description?: string;
  price: number;
  quantityTotal: number;
  salesStart?: string;
  salesEnd?: string;
  isActive: boolean;
};

export type TicketTypeUpdatePayload = TicketTypeCreatePayload;

export async function fetchTicketTypes(eventId: string, includeInactive = false) {
  const { data } = await axios.get<TicketType[]>(`/events/${eventId}/tickettypes`, {
    params: { includeInactive },
  });
  return data;
}

export async function fetchTicketTypeDetail(eventId: string, ticketTypeId: string) {
  const { data } = await axios.get<TicketType>(`/events/${eventId}/tickettypes/${ticketTypeId}`);
  return data;
}

export async function createTicketType(eventId: string, payload: TicketTypeCreatePayload) {
  const { data } = await axios.post<TicketType>(`/events/${eventId}/tickettypes`, payload);
  return data;
}

export async function updateTicketType(
  eventId: string,
  ticketTypeId: string,
  payload: TicketTypeUpdatePayload
) {
  const { data } = await axios.put<TicketType>(`/events/${eventId}/tickettypes/${ticketTypeId}`, payload);
  return data;
}

export async function deleteTicketType(eventId: string, ticketTypeId: string) {
  await axios.delete(`/events/${eventId}/tickettypes/${ticketTypeId}`);
}

