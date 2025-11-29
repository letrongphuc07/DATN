import axios from './axiosInstance';

export type AuthResponse = {
  accessToken: string;
  userId: string;
  email: string;
  roles: string[];
};

export async function login(email: string, password: string): Promise<AuthResponse> {
  const { data } = await axios.post<AuthResponse>('/auth/login', { email, password });
  return data;
}

export async function register(email: string, password: string): Promise<AuthResponse> {
  const { data } = await axios.post<AuthResponse>('/auth/register', { email, password });
  return data;
}

export type MeResponse = {
  userId: string;
  email: string;
  roles: string[];
};

export async function me(): Promise<MeResponse> {
  const { data } = await axios.get<MeResponse>('/auth/me');
  return data;
}


