const BASE = '/api';

export function getToken() {
  return localStorage.getItem('smartcare_token');
}

export function setSession(token, user) {
  localStorage.setItem('smartcare_token', token);
  localStorage.setItem('smartcare_user', JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem('smartcare_token');
  localStorage.removeItem('smartcare_user');
}

export function getStoredUser() {
  try { return JSON.parse(localStorage.getItem('smartcare_user')); } catch { return null; }
}

async function request(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, { ...options, headers });
  if (res.status === 401) {
    clearSession();
    if (!location.pathname.startsWith('/login')) location.href = '/login';
    throw new Error('Session expired. Please login again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  get: (p) => request(p),
  post: (p, body) => request(p, { method: 'POST', body: JSON.stringify(body || {}) }),
  put: (p, body) => request(p, { method: 'PUT', body: JSON.stringify(body || {}) }),
  del: (p) => request(p, { method: 'DELETE' }),
};
