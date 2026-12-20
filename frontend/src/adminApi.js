import { API_ORIGIN } from "./config.js";
import { demoRequest } from "./demoApi.js";

// Demo mode exists only in the dev server started with `npm run dev:demo`.
// import.meta.env.DEV is false in real builds, so the sample-data code is removed from them.
export const DEMO = import.meta.env.DEV && import.meta.env.VITE_DEMO_MODE === "true";

const BASE = `${API_ORIGIN}/api/v1`;
const TOKEN_KEY = "ventrixAdminToken";
const USER_KEY = "ventrixAdminUser";

// The admin session lives in sessionStorage (cleared when the tab closes) and
// uses its own keys, so it never mixes with a normal job-seeker/company login.
export const getToken = () => sessionStorage.getItem(TOKEN_KEY);

export function getStoredUser() {
  try {
    return JSON.parse(sessionStorage.getItem(USER_KEY));
  } catch {
    return null;
  }
}

export function saveSession(token, user) {
  sessionStorage.setItem(TOKEN_KEY, token);
  sessionStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
}

let unauthorizedHandler = null;
export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

async function request(path, { method = "GET", body, auth = true } = {}) {
  if (DEMO) return demoRequest(path, { method, body }, getStoredUser());

  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (auth && getToken()) headers.Authorization = `Bearer ${getToken()}`;

  let response;
  try {
    response = await fetch(BASE + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new Error("Can't reach the server. Check your connection and try again.");
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    /* non-JSON response */
  }

  if (!response.ok) {
    const sessionLost =
      auth &&
      (response.status === 401 ||
        (response.status === 403 && path.startsWith("/admin")));
    if (sessionLost && unauthorizedHandler) unauthorizedHandler();

    throw new Error(
      (data && data.message) ||
        (response.status >= 500
          ? "The server isn't responding. Please try again."
          : `Request failed (${response.status}).`)
    );
  }

  return data;
}

export const api = (path, options) => request(path, options);
export const publicPost = (path, body) =>
  request(path, { method: "POST", body, auth: false });
