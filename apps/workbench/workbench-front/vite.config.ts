import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import pkg from "./package.json" with { type: "json" };

// Localhost only; /api goes to workbench-back. Ports are fixed per app (apps/README.md).
export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  optimizeDeps: { exclude: ["web-ifc"] }, // its wasm is located by URL (viewer/ifc.ts)
  server: {
    host: "127.0.0.1",
    port: 5430,
    strictPort: true,
    proxy: { "/api": "http://127.0.0.1:4200" },
  },
});
