// Allow overriding the API base URL via env var (e.g. VITE_API_BASE),
// but fall back to the local proxy path for dev.
const API_BASE = import.meta?.env?.VITE_API_BASE || "/api";

function getToken() {
  return localStorage.getItem("swipeswap_token");
}

function clearToken() {
  localStorage.removeItem("swipeswap_token");
  localStorage.removeItem("swipeswap_user");
}

export async function api(endpoint, options = {}) {
  const token = getToken();
  const headers = { "Content-Type": "application/json", ...options.headers };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${API_BASE}${endpoint}`, { ...options, headers });
  } catch {
    throw new Error(
      "Cannot connect to server. Make sure the backend is running."
    );
  }

  const data = await res.json().catch(() => null);

  if (res.status === 401) {
    // Use server message for login failures (e.g. wrong email/password)
    if (data?.error) {
      throw new Error(data.error);
    }
    clearToken();
    throw new Error("Session expired. Please log in again.");
  }

  if (!res.ok) {
    const msg = data?.error || `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data;
}
