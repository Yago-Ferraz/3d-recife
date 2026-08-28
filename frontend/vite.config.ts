import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import cesium from "vite-plugin-cesium";

export default defineConfig({
  // cesium() copia os assets de runtime (Workers, texturas, widgets) para o
  // build e define o CESIUM_BASE_URL. Sem ele o build sobe e quebra em runtime.
  plugins: [react(), cesium()],

  server: {
    host: true,
    port: 5173,
    // Bind mount no Windows não propaga eventos de inotify: sem polling o HMR
    // não percebe suas edições.
    watch: { usePolling: true },
    proxy: {
      "/api": {
        target: process.env.API_PROXY ?? "http://web:8000",
        changeOrigin: true,
      },
      // Os 3D Tiles são arquivos estáticos servidos pelo nginx. Sem este proxy
      // o Vite devolve o index.html e o Cesium falha em silêncio.
      "/tiles": {
        target: process.env.ESTATICOS_PROXY ?? "http://nginx:80",
        changeOrigin: true,
      },
    },
  },
});
