const BASE = "/api";

// Called whenever a data request comes back 401 (session expired, idle
// timeout, signed out in another tab...). App.jsx registers a handler that
// drops back to the sign-in screen.
let unauthorizedHandler = null;
export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      // Required by the server on every state-changing request (CSRF guard).
      "X-Requested-With": "DeedTracker",
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    if (res.status === 401 && !path.startsWith("/auth/") && unauthorizedHandler) {
      unauthorizedHandler();
    }
    const err = new Error(body.error || `Request failed: ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export const api = {
  // Auth - returns { user }
  me: () => request("/auth/me"),
  login: (username, password) =>
    request("/auth/login", { method: "POST", body: JSON.stringify({ username, password }) }),
  logout: () => request("/auth/logout", { method: "POST" }),

  // Returns { workspaces, total, page, limit }
  listWorkspaces: (page = 1, limit = 20) =>
    request(`/workspaces?page=${page}&limit=${limit}`),
  getWorkspace: (id) => request(`/workspaces/${id}`),
  createWorkspace: (name, description) =>
    request("/workspaces", { method: "POST", body: JSON.stringify({ name, description }) }),
  updateWorkspace: (id, data) =>
    request(`/workspaces/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteWorkspace: (id) => request(`/workspaces/${id}`, { method: "DELETE" }),

  listDeeds: (workspaceId) => request(`/workspaces/${workspaceId}/deeds`),
  createDeeds: (workspaceId, deeds) =>
    request(`/workspaces/${workspaceId}/deeds`, {
      method: "POST",
      body: JSON.stringify({ deeds }),
    }),
  updateDeed: (workspaceId, deedId, data) =>
    request(`/workspaces/${workspaceId}/deeds/${deedId}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),
  deleteDeed: (workspaceId, deedId) =>
    request(`/workspaces/${workspaceId}/deeds/${deedId}`, { method: "DELETE" }),

  listRelationships: (workspaceId) => request(`/workspaces/${workspaceId}/relationships`),
  createRelationships: (workspaceId, relationships) =>
    request(`/workspaces/${workspaceId}/relationships`, {
      method: "POST",
      body: JSON.stringify({ relationships }),
    }),
  deleteRelationship: (workspaceId, relationshipId) =>
    request(`/workspaces/${workspaceId}/relationships/${relationshipId}`, {
      method: "DELETE",
    }),
  updateRelationship: (workspaceId, relationshipId, data) =>
    request(`/workspaces/${workspaceId}/relationships/${relationshipId}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  // Returns { results, total, page, limit }
  search: (q, topic, workspaceId, page = 1, limit = 25, exact = false) => {
    const params = new URLSearchParams({ q, topic, page, limit });
    if (workspaceId) params.set("workspaceId", workspaceId);
    if (exact) params.set("exact", "true");
    return request(`/search?${params.toString()}`);
  },

  exportWorkspaceUrl: (workspaceId) => `${BASE}/workspaces/${workspaceId}/export`,
};
