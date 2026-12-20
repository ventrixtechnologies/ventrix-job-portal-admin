import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Port 3001 keeps the admin panel from clashing with the main site (port 3000).
export default defineConfig({
  plugins: [react()],
  server: { port: 3001, strictPort: true },
  preview: { port: 3001 }
});
