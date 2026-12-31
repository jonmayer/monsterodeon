import { defineConfig } from "vite";

// Local builds stay at /. The Pages workflow sets PAGES_BASE to the site path,
// which is /monsterodeon/ for this project repository.
const pagesBase = process.env.PAGES_BASE || "/";
const base = pagesBase.endsWith("/") ? pagesBase : `${pagesBase}/`;

/** Vite's dev client needs inline scripts and a local websocket, which the production CSP blocks. */
function stripCspInDev() {
  return {
    name: "strip-csp-in-dev",
    transformIndexHtml: {
      order: "pre",
      handler(html, ctx) {
        if (!ctx.server) return html;
        return html.replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]*>/, "");
      },
    },
  };
}

export default defineConfig({
  base,
  plugins: [stripCspInDev()],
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
