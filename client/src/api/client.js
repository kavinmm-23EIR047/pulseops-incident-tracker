const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

/**
 * Custom error raised when an API request fails or returns success: false.
 */
export class ApiError extends Error {
  constructor(message, status = 500, details = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok || !payload?.success) {
    const message =
      payload?.error?.message || `Request failed with status ${response.status}`;
    const details = payload?.error?.details || [];
    throw new ApiError(message, response.status, details);
  }

  return payload.data;
}

function buildQuery(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      search.set(key, String(value).trim());
    }
  });
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export const api = {
  getHealth: () => request('/health'),
  getMeta: () => request('/meta'),
  getDashboardSummary: () => request('/dashboard/summary'),

  getServices: (params) => request(`/services${buildQuery(params)}`),
  createService: (body) =>
    request('/services', { method: 'POST', body: JSON.stringify(body) }),
  updateService: (id, body) =>
    request(`/services/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  probeService: (id) => request(`/services/${id}/probe`, { method: 'POST' }),
  deleteService: (id) => request(`/services/${id}`, { method: 'DELETE' }),

  getIncidents: (params) => request(`/incidents${buildQuery(params)}`),
  getIncidentById: (id) => request(`/incidents/${id}`),
  createIncident: (body) =>
    request('/incidents', { method: 'POST', body: JSON.stringify(body) }),
  updateIncident: (id, body) =>
    request(`/incidents/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteIncident: (id) => request(`/incidents/${id}`, { method: 'DELETE' }),
};
