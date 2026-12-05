import { defineConfig } from "vite";

export default defineConfig({
  build: {
    rollupOptions: {
      input: ["index.html", "sketch-room.html"],
    },
  },
  server: {
    strictPort: true,
    proxy: {
      "/api/": process.env.DND_BACKEND_URL || "http://127.0.0.1:8000",
    },
  },
});
