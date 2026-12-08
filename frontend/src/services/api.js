const STORAGE_API_KEY = 'eventhub_custom_api_url';

export function normalizeApiUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  const parsed = new URL(trimmed);
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Backend URL must start with http:// or https://');
  }
  const clean = parsed.toString().replace(/\/+$/, '');
  return clean.endsWith('/api') ? clean : `${clean}/api`;
}

export function getCustomApiUrl() {
  return localStorage.getItem(STORAGE_API_KEY) || '';
}

export function setCustomApiUrl(rawUrl) {
  const normalized = normalizeApiUrl(rawUrl);
  if (normalized) {
    localStorage.setItem(STORAGE_API_KEY, normalized);
  } else {
    localStorage.removeItem(STORAGE_API_KEY);
  }
  return normalized;
}

export function getApiBase() {
  return getCustomApiUrl() || import.meta.env.VITE_API_URL || '/api';
}

export function getStoredToken() {
  return localStorage.getItem('eventhub_token');
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem('eventhub_token', token);
  } else {
    localStorage.removeItem('eventhub_token');
  }
}

export function getOrCreateHoldIdempotencyKey(holdId) {
  const storageKey = `eventhub_idem_${holdId}`;
  let key = sessionStorage.getItem(storageKey);
  if (!key) {
    key =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? `eh-${crypto.randomUUID()}`
        : `eh-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(storageKey, key);
  }
  return key;
}

async function request(path, options = {}) {
  const apiBase = getApiBase();
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${apiBase}${path}`, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await res.json().catch(() => ({}))
    : {};

  if (!res.ok) {
    const isMissingStaticBackend =
      res.status === 404 &&
      apiBase === '/api' &&
      !contentType.includes('application/json');

    const message = isMissingStaticBackend
      ? 'Backend API is not connected to this static host. Deploy backend/ + PostgreSQL and set VITE_API_URL, or run locally at http://localhost:5000.'
      : payload.error || `Request failed with status ${res.status}`;

    const err = new Error(message);
    err.status = res.status;
    err.details = payload.details;
    err.isMissingStaticBackend = isMissingStaticBackend;
    throw err;
  }
  return payload;
}

export const authApi = {
  register: (data) =>
    request('/auth/register', { method: 'POST', body: JSON.stringify(data) }),
  login: (data) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify(data) }),
  me: () => request('/auth/me'),
};

export const eventsApi = {
  list: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        qs.set(k, String(v));
      }
    });
    const queryString = qs.toString();
    return request(`/events${queryString ? `?${queryString}` : ''}`);
  },
  getById: (id) => request(`/events/${id}`),
  create: (data) =>
    request('/events', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) =>
    request(`/events/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  remove: (id, mode = 'delete') =>
    request(`/events/${id}${mode === 'cancel' ? '?mode=cancel' : ''}`, {
      method: 'DELETE',
    }),
};

export const holdsApi = {
  create: (eventId, payload) =>
    request(`/events/${eventId}/holds`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getById: (holdId) => request(`/holds/${holdId}`),
  cancel: (holdId) => request(`/holds/${holdId}`, { method: 'DELETE' }),
  confirm: (holdId, idempotencyKey) =>
    request(`/holds/${holdId}/confirm`, {
      method: 'POST',
      headers: {
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({ idempotency_key: idempotencyKey }),
    }),
};

export const bookingsApi = {
  getMyDashboard: () => request('/bookings/my'),
  getById: (bookingId) => request(`/bookings/${bookingId}`),
  cancel: (bookingId) =>
    request(`/bookings/${bookingId}`, { method: 'DELETE' }),
};
