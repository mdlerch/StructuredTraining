const BASE = '/exercise-api';

const TOKEN_KEY = 'exercise_tracker_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, { headers, ...options });
  if (res.status === 204) return null;
  if (res.status === 401) {
    clearToken();
    window.dispatchEvent(new Event('auth:expired'));
    throw new Error('Unauthorized');
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `API error ${res.status}`);
  }
  return res.json();
}

export const api = {
  // Auth
  login: (username, password) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  logout: () =>
    request('/auth/logout', { method: 'POST' }),
  register: (username, password) =>
    request('/auth/register', { method: 'POST', body: JSON.stringify({ username, password }) }),
  me: () => request('/auth/me'),
  changePassword: (currentPassword, newPassword) =>
    request('/auth/password', { method: 'PUT', body: JSON.stringify({ currentPassword, newPassword }) }),
  getPrefs: () => request('/prefs'),
  updatePrefs: (prefs) => request('/prefs', { method: 'PUT', body: JSON.stringify(prefs) }),

  exportData: () => request('/data/export'),
  importData: (data) => request('/data/import', { method: 'POST', body: JSON.stringify(data) }),

  // Profile
  getProfile: () => request('/profile'),
  upsertMeasurement: (metric, date, value) =>
    request(`/profile/${metric}`, { method: 'POST', body: JSON.stringify({ date, value }) }),
  updateMeasurement: (metric, id, date, value) =>
    request(`/profile/${metric}/${id}`, { method: 'PUT', body: JSON.stringify({ date, value }) }),
  deleteMeasurement: (metric, id) =>
    request(`/profile/${metric}/${id}`, { method: 'DELETE' }),

  // Exercises
  getExercises: () => request('/exercises'),
  createExercise: (data) => request('/exercises', { method: 'POST', body: JSON.stringify(data) }),
  updateExercise: (id, data) => request(`/exercises/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteExercise: (id) => request(`/exercises/${id}`, { method: 'DELETE' }),
  upsertTarget: (exerciseId, entry) =>
    request(`/exercises/${exerciseId}/target`, { method: 'POST', body: JSON.stringify(entry) }),
  updateTarget: (exerciseId, tid, entry) =>
    request(`/exercises/${exerciseId}/target/${tid}`, { method: 'PUT', body: JSON.stringify(entry) }),
  deleteTarget: (exerciseId, tid) =>
    request(`/exercises/${exerciseId}/target/${tid}`, { method: 'DELETE' }),

  // Sessions
  getSessions: () => request('/sessions'),
  createSession: (data) => request('/sessions', { method: 'POST', body: JSON.stringify(data) }),
  updateSession: (id, data) => request(`/sessions/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteSession: (id) => request(`/sessions/${id}`, { method: 'DELETE' }),
};
