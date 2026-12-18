import { defineConfig } from "vite";

export default defineConfig({
  // Caminhos relativos: o mesmo build serve em qualquer pasta (ex.: /leitor/ no servidor do portal).
  base: "./",
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 6000,
  },
  esbuild: {
    target: "es2022",
  },
  optimizeDeps: {
    esbuildOptions: { target: "es2022" },
  },
  server: {
    host: true,
  },
});
