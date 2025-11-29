import axios from './axiosInstance';
import { EventDetail, EventListItem, Pagination } from '../types';

export async function fetchEvents(params?: {
  search?: string;
  categoryId?: string;
  page?: number;
  pageSize?: number;
}) {
  const { data } = await axios.get<Pagination<EventListItem>>('/events', { params });
  return data;
}

export async function fetchEventDetail(id: string) {
  const { data } = await axios.get<EventDetail>(`/events/${id}`);
  return data;
}

export type EventCreatePayload = {
  name: string;
  slug?: string;
  description?: string;
  startTime: string;
  endTime: string;
  venueId: string;
  organizerId: string;
  categoryId?: string;
  status: number;
  coverImageUrl?: string;
};

export type EventUpdatePayload = EventCreatePayload;

export async function createEvent(payload: EventCreatePayload) {
  const { data } = await axios.post<{ id: string }>(`/events`, payload);
  return data;
}

export async function updateEvent(id: string, payload: EventUpdatePayload) {
  await axios.put(`/events/${id}`, payload);
}

export async function deleteEvent(id: string) {
  await axios.delete(`/events/${id}`);
}

