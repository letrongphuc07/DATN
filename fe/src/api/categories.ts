import axios from './axiosInstance';
import { Category } from '../types';

export type CategoryPayload = {
  name: string;
  description?: string;
};

export async function fetchCategories() {
  const { data } = await axios.get<Category[]>('/categories');
  return data;
}

export async function createCategory(payload: CategoryPayload) {
  const { data } = await axios.post<Category>('/categories', payload);
  return data;
}

export async function updateCategory(id: string, payload: CategoryPayload) {
  const { data } = await axios.put<Category>(`/categories/${id}`, payload);
  return data;
}

export async function deleteCategory(id: string) {
  await axios.delete(`/categories/${id}`);
}


