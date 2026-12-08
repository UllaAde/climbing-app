const API = '/api';

export async function api(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const detail = body?.detail;
    const message = Array.isArray(detail) ? detail[0]?.msg : detail;
    const error = new Error(typeof message === 'string' ? message : `Request failed (${res.status}).`);
    error.status = res.status;
    throw error;
  }
  return res.json();
}

export const auth = {
  register: (email, password) =>
    api('/register', { method: 'POST', body: JSON.stringify({ email, password }) }),
  login: (email, password) =>
    api('/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  logout: () => api('/logout', { method: 'POST' }),
  me: () => api('/me'),
};

export const events = {
  list: () => api('/events'),
  get: (slug) => api(`/events/${slug}`),
};

export const profile = {
  get: () => api('/me/profile'),
  save: details => api('/me/profile', { method: 'PUT', body: JSON.stringify(details) }),
  changePassword: (currentPassword, newPassword) => api('/me/password', {
    method: 'PUT',
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
  }),
};

export const favorites = {
  list: () => api('/favorites'),
  add: (eventId) => api('/favorites', { method: 'POST', body: JSON.stringify({ event_id: eventId }) }),
  remove: (eventId) => api(`/favorites/${eventId}`, { method: 'DELETE' }),
};

export const forum = {
  list: () => api('/forum/topics'),
  topic: id => api(`/forum/topics/${id}`),
  create: topic => api('/forum/topics', { method: 'POST', body: JSON.stringify(topic) }),
  reply: (id, body) => api(`/forum/topics/${id}/replies`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  }),
};
