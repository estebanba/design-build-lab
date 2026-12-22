import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import pkg from "./package.json" with { type: "json" };

// Localhost only; /api goes to workbench-back. Ports are fixed per app (apps/README.md).
export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  optimizeDeps: { exclude: ["web-ifc"] }, // its wasm is located by URL (modules/model/ifc.ts)
  // large libraries in chunks of their own: cached apart from the app's code, and three and web-ifc load only
  // with the first 3D view or model (review E 2.9)
  build: {
    rolldownOptions: {
      output: {
        advancedChunks: {
          groups: [
            { name: "web-ifc", test: /node_modules[\\/]web-ifc/ },
            { name: "three", test: /node_modules[\\/]three/ },
            { name: "dockview", test: /node_modules[\\/]dockview/ },
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
          ],
        },
      },
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5430,
    strictPort: true,
    proxy: { "/api": "http://127.0.0.1:4200" },
  },
});
