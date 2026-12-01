import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const TOKEN_KEY = 'ecocrisp_token';
const ADMIN_TOKEN_KEY = 'ecocrisp_admin_token';
const DELIVERY_TOKEN_KEY = 'ecocrisp_delivery_token';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  const path = window.location.pathname;
  if (path.startsWith('/admin')) {
    return (
      sessionStorage.getItem(ADMIN_TOKEN_KEY) ||
      sessionStorage.getItem(TOKEN_KEY) ||
      localStorage.getItem(ADMIN_TOKEN_KEY) ||
      null
    );
  }
  if (path.startsWith('/delivery')) {
    return (
      sessionStorage.getItem(DELIVERY_TOKEN_KEY) ||
      sessionStorage.getItem(TOKEN_KEY) ||
      localStorage.getItem(DELIVERY_TOKEN_KEY) ||
      null
    );
  }
  // Customer / public portal
  return (
    sessionStorage.getItem(TOKEN_KEY) ||
    sessionStorage.getItem(ADMIN_TOKEN_KEY) ||
    sessionStorage.getItem(DELIVERY_TOKEN_KEY) ||
    null
  );
}

export function setToken(token: string, role?: string) {
  if (typeof window === 'undefined') return;
  // Use sessionStorage to isolate sessions per browser tab (Admin / Customer / Delivery Agent)
  sessionStorage.setItem(TOKEN_KEY, token);
  if (role === 'admin' || role === 'manager' || window.location.pathname.startsWith('/admin')) {
    sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
  }
  if (role === 'delivery_agent' || window.location.pathname.startsWith('/delivery')) {
    sessionStorage.setItem(DELIVERY_TOKEN_KEY, token);
  }
}

export function clearToken() {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  sessionStorage.removeItem(DELIVERY_TOKEN_KEY);
  sessionStorage.removeItem('ecocrisp_delivery_agent');
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(ADMIN_TOKEN_KEY);
  localStorage.removeItem(DELIVERY_TOKEN_KEY);
  localStorage.removeItem('ecocrisp_delivery_agent');
}

export const api = axios.create({
  baseURL: API_URL,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ message?: string; error?: string }>) => {
    const message = error.response?.data?.message || error.response?.data?.error || error.message || 'An unexpected error occurred';
    if (error.response?.status === 401) clearToken();
    return Promise.reject(new Error(message));
  }
);

export default api;
