import { defineConfig } from "vite";

export default defineConfig({
  server: {
    strictPort: true,
    proxy: {
      "/api/": process.env.DND_BACKEND_URL || "http://127.0.0.1:8000",
    },
  },
});
