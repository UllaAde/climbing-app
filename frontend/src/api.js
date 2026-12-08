const API = '/api';

export async function api(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) throw new Error(await res.text());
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

export const favorites = {
  list: () => api('/favorites'),
  add: (eventId) => api('/favorites', { method: 'POST', body: JSON.stringify({ event_id: eventId }) }),
  remove: (eventId) => api(`/favorites/${eventId}`, { method: 'DELETE' }),
};