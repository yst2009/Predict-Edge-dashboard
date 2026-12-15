const TOKEN_KEY = 'predictedge_token';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || 'Request failed');
    err.code = data.code || 'ERROR';
    err.status = res.status;
    throw err;
  }

  return data;
}

export const api = {
  getBrandLogo: () => request('/api/brand'),
  updateBrandLogo: (logoUrl) =>
    request('/api/brand/logo', {
      method: 'PUT',
      body: JSON.stringify({ logoUrl }),
    }),

  signup: (payload) =>
    request('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () =>
    request('/api/auth/logout', {
      method: 'POST',
    }),
  getMe: () => request('/api/auth/me'),
  updateProfile: (payload) =>
    request('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getFactories: () => request('/api/factories'),
  createFactory: (payload) =>
    request('/api/factories', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createSampleFactory: () =>
    request('/api/factories/sample', {
      method: 'POST',
    }),
  updateFactory: (id, payload) =>
    request(`/api/factories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteFactory: (id) =>
    request(`/api/factories/${id}`, {
      method: 'DELETE',
    }),

  getMachines: (factoryId) => request(`/api/factories/${factoryId}/machines`),
  addMachine: (factoryId, payload) =>
    request(`/api/factories/${factoryId}/machines`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateMachine: (id, payload) =>
    request(`/api/machines/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteMachine: (id) =>
    request(`/api/machines/${id}`, {
      method: 'DELETE',
    }),
  tickTelemetry: (factoryId) =>
    request(`/api/factories/${factoryId}/telemetry/tick`, {
      method: 'POST',
    }),
  getTelemetryHistory: (machine, range = '24h') => {
    const params = new URLSearchParams({ machine, range });
    return request(`/api/telemetry/history?${params.toString()}`);
  },
};
