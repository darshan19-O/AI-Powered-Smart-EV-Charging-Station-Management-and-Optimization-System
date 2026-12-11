const API_BASE = "/api";

export function getStoredToken() {
  return localStorage.getItem("voltai_token");
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem("voltai_token", token);
  } else {
    localStorage.removeItem("voltai_token");
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  health: () => request("/health"),
  login: (email, password) =>
    request("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  register: (payload) =>
    request("/auth/register", { method: "POST", body: JSON.stringify(payload) }),
  me: () => request("/auth/me"),

  getStations: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set("search", params.search);
    if (params.connector && params.connector !== "ALL") qs.set("connector", params.connector);
    if (params.availableOnly) qs.set("available_only", "true");
    const query = qs.toString();
    return request(`/stations${query ? `?${query}` : ""}`);
  },

  getDemandForecast: (stationId, dayOfWeek) => {
    const qs = dayOfWeek !== undefined ? `?day_of_week=${dayOfWeek}` : "";
    return request(`/ai/demand/${stationId}${qs}`);
  },

  getRenewablePlan: (stationId, requiredKwh = 22) =>
    request(`/ai/renewable-optimization/${stationId}?required_kwh=${requiredKwh}`),

  recommendStations: (payload) =>
    request("/ai/recommend", { method: "POST", body: JSON.stringify(payload) }),

  getFaultPredictions: () => request("/ai/fault-predictions"),

  getBookings: () => request("/bookings"),
  createBooking: (payload) =>
    request("/bookings", { method: "POST", body: JSON.stringify(payload) }),
  cancelBooking: (bookingId) =>
    request(`/bookings/${bookingId}/cancel`, { method: "PATCH" }),

  getAdminOverview: () => request("/admin/overview"),
  createStation: (payload) =>
    request("/admin/stations", { method: "POST", body: JSON.stringify(payload) }),
  updateCharger: (chargerId, payload) =>
    request(`/admin/chargers/${chargerId}`, { method: "PATCH", body: JSON.stringify(payload) }),
};
