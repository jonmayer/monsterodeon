import { defineConfig } from "vite";

// Local builds stay at /. The Pages workflow sets PAGES_BASE to the site path,
// which is /monsterodeon/ for this project repository.
const pagesBase = process.env.PAGES_BASE || "/";
const base = pagesBase.endsWith("/") ? pagesBase : `${pagesBase}/`;

export default defineConfig({
  base,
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
