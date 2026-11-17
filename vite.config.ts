import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { type CspSources, injectCsp } from "./scripts/csp";

/**
 * Memasang Content Security Policy sebagai meta di index.html hasil build, dengan host API
 * dan collab dari env (lihat scripts/csp.ts). Tidak dipakai di dev server.
 */
function contentSecurityPolicy(): Plugin {
  let sources: CspSources = { apiUrl: "", collabUrl: "" };
  return {
    name: "infinite-notion:csp",
    apply: "build",
    configResolved(config) {
      sources = { apiUrl: config.env.VITE_API_URL, collabUrl: config.env.VITE_COLLAB_URL };
    },
    transformIndexHtml: {
      // Setelah Vite selesai menulis tag script dan stylesheet hasil build.
      order: "post",
      handler: (html) => injectCsp(html, sources),
    },
  };
}

export default defineConfig({
  plugins: [
    // Harus sebelum plugin React: men-generate src/routeTree.gen.ts dari src/routes
    // dan memecah kode per route secara otomatis.
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    contentSecurityPolicy(),
  ],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  // Server e2e memakai folder cache sendiri (lihat playwright.config.ts), supaya optimasi
  // dependency-nya tidak bertabrakan dengan dev server yang sedang dipakai di port 5173.
  cacheDir: process.env.VITE_CACHE_DIR || "node_modules/.vite",
  optimizeDeps: {
    // Dependency yang hanya dimuat lewat import dinamis (palet pencarian, pemilih ikon)
    // dioptimasi sejak awal. Tanpa ini Vite baru menemukannya saat pertama dibuka, lalu
    // mengoptimasi ulang dan memuat ulang semua tab yang sedang terbuka.
    include: ["cmdk", "@base-ui/react/popover"],
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
