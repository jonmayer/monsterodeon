import { defineConfig } from "vite";

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: "index.html",
        about: "ABOUT.html",
      },
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
  },
});
