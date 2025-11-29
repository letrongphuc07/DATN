import axios from './axiosInstance';
import { Organizer } from '../types';

export type OrganizerPayload = {
  name: string;
  contactEmail?: string;
  contactPhone?: string;
  website?: string;
  description?: string;
  ownerUserId?: string;
};

export async function fetchOrganizers() {
  const { data } = await axios.get<Organizer[]>('/organizers');
  return data;
}

export async function createOrganizer(payload: OrganizerPayload) {
  const { data } = await axios.post<Organizer>('/organizers', payload);
  return data;
}

export async function updateOrganizer(id: string, payload: OrganizerPayload) {
  const { data } = await axios.put<Organizer>(`/organizers/${id}`, payload);
  return data;
}

export async function deleteOrganizer(id: string) {
  await axios.delete(`/organizers/${id}`);
}


