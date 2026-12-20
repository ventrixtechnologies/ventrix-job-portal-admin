// Address of the admin API (the ventrix-admin backend, NOT the main website's API).
// Set VITE_API_ORIGIN when you deploy; locally it defaults to the admin backend's port.
export const API_ORIGIN = (
  import.meta.env.VITE_API_ORIGIN || "http://localhost:5001"
).replace(/\/+$/, "");

// Where the "View website" menu link goes.
export const WEBSITE_URL =
  import.meta.env.VITE_WEBSITE_URL || "https://www.ventrixcareeros.com";

// Where the "View Ventrix Hire" link goes
export const HIRE_APP_URL =
  import.meta.env.VITE_HIRE_APP_URL || "https://ventrix-hire.vercel.app";
