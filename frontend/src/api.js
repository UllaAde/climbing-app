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

const forumTopics = '/forum/topics';
function postPath(topicId, replyId) {
  const topicPath = `${forumTopics}/${topicId}`;
  return replyId == null ? topicPath : `${topicPath}/replies/${replyId}`;
}

function forumWrite(path, method, data) {
  return api(path, { method, body: JSON.stringify(data) });
}

export const forum = {
  list: (filters, signal) => api(`${forumTopics}?${new URLSearchParams(filters)}`, { signal }),
  topic: (id, { olderThan, focusReply, signal } = {}) => {
    const params = new URLSearchParams();
    if (olderThan) params.set('older_than', olderThan);
    if (focusReply) params.set('focus_reply', focusReply);
    return api(`${postPath(id)}?${params}`, { signal });
  },
  create: topic => forumWrite(forumTopics, 'POST', topic),
  reply: (id, data) => forumWrite(`${postPath(id)}/replies`, 'POST', data),
  edit: (id, replyId, data) => forumWrite(postPath(id, replyId), 'PUT', data),
  remove: (id, replyId) => forumWrite(postPath(id, replyId), 'DELETE'),
  helpful: (id, replyId, enabled) => forumWrite(`${postPath(id, replyId)}/helpful`, 'PUT', { enabled }),
  report: (id, replyId, reason) => forumWrite(`${postPath(id, replyId)}/reports`, 'POST', { reason }),
  photo: (id, replyId) => `${API}${postPath(id, replyId)}/photo`,
  accept: (id, replyId) => forumWrite(`${postPath(id)}/accepted`, 'PUT', { reply_id: replyId }),
  bookmark: (id, enabled) => forumWrite(`${postPath(id)}/bookmark`, 'PUT', { enabled }),
  read: (id, revision) => forumWrite(`${postPath(id)}/read`, 'PUT', { revision }),
  reports: () => api('/forum/reports'),
  resolve: id => forumWrite(`/forum/reports/${id}/resolve`, 'PUT'),
};
