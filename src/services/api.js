import axios from "axios";

// Empty means "same origin": the Vite proxy in development, Express in Docker.
// Set VITE_API_URL only when the API lives on another domain.
export const API_URL = import.meta.env.VITE_API_URL || "";

// Create axios instance with default config
const api = axios.create({
  baseURL: API_URL,
  headers: {
    "Content-Type": "application/json",
    "X-Requested-With": "XMLHttpRequest",
  },
  withCredentials: true, // Important for session cookies
});

// Safari blocks cross-site cookies, so on the deployed site the session id travels in a header
const TOKEN_KEY = "dd_auth_token";
const storage = {
  get: () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set: (value) => { try { localStorage.setItem(TOKEN_KEY, value); } catch { /* private mode */ } },
  clear: () => { try { localStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(TOKEN_KEY); } catch { /* private mode */ } },
};

// The session's CSRF token, fetched once and sent with every write
let csrfToken = null;
const getCsrfToken = () => {
  csrfToken ??= api
    .get("/api/csrf-token")
    .then((response) => response.data.csrfToken)
    .catch((error) => {
      csrfToken = null;
      throw error;
    });
  return csrfToken;
};

api.interceptors.request.use(async (config) => {
  const token = storage.get();
  if (token) config.headers["X-Auth-Token"] = token;
  if (config.method !== "get") config.headers["X-CSRF-Token"] = await getCsrfToken();
  return config;
});

// Login and logout both start a new session, which has a new CSRF token
const CHANGES_SESSION = /\/api\/auth\/(login|signup|logout)$/;

api.interceptors.response.use(
  (response) => {
    const token = response.headers["x-auth-token"];
    if (token) storage.set(token);
    if (CHANGES_SESSION.test(response.config.url)) csrfToken = null;
    if (response.config.url.endsWith("/logout")) storage.clear();
    return response;
  },
  (error) => {
    if (!error.response) {
      return Promise.reject(new Error("Cannot reach the server. Check your connection and try again."));
    }
    // The server lost our session's token (for example after a restart): get a new one and retry once
    if (error.response.data?.code === "CSRF" && !error.config.retried) {
      csrfToken = null;
      return api.request({ ...error.config, retried: true });
    }
    return Promise.reject(error);
  },
);

/** The same calls, resolving to the response body. */
export const http = {
  get: (url, params) => api.get(url, { params }).then((response) => response.data),
  post: (url, body) => api.post(url, body).then((response) => response.data),
  put: (url, body) => api.put(url, body).then((response) => response.data),
  patch: (url, body) => api.patch(url, body).then((response) => response.data),
  delete: (url) => api.delete(url).then((response) => response.data),
};

export default api;
