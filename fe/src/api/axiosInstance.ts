import axios from 'axios';

const axiosInstance = axios.create({
  baseURL: 'https://localhost:7186/api',
  withCredentials: true,
});

// Interceptor to attach bearer token if available
axiosInstance.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default axiosInstance;


