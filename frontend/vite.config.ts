import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// Port inside the container: deliberately uncommon. Keep it in sync with nginx.conf and the Dockerfile.
const DEV_SERVER_PORT = 38301
// The api container in Compose (API_PROXY_TARGET); a locally published api otherwise.
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:38201'
// Bind mounts from Windows and macOS hosts emit no file events, so Compose turns polling on.
const usePolling = process.env.WATCH_POLLING === 'true'

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [vue(), tailwindcss()],
  resolve: {
    // Aliases live in tsconfig.paths.json
    tsconfigPaths: true,
  },
  server: {
    port: DEV_SERVER_PORT,
    strictPort: true,
    watch: { usePolling },
    // In production Traefik sends these paths to the api; the dev server does the same,
    // so the browser always talks to one origin and the CSRF origin check (SEG-04) passes.
    proxy: { '/api': apiTarget, '/leitor': apiTarget },
  },
})
