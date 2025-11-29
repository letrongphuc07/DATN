import axios from './axiosInstance';
import { Venue } from '../types';

export type VenuePayload = {
  name: string;
  addressLine1?: string;
  addressLine2?: string;
  ward?: string;
  district?: string;
  city?: string;
  province?: string;
  country?: string;
  postalCode?: string;
  capacity?: number;
  mapUrl?: string;
};

export async function fetchVenues() {
  const { data } = await axios.get<Venue[]>('/venues');
  return data;
}

export async function createVenue(payload: VenuePayload) {
  const { data } = await axios.post<Venue>('/venues', payload);
  return data;
}

export async function updateVenue(id: string, payload: VenuePayload) {
  const { data } = await axios.put<Venue>(`/venues/${id}`, payload);
  return data;
}

export async function deleteVenue(id: string) {
  await axios.delete(`/venues/${id}`);
}


