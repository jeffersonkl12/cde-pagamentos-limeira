# syntax=docker/dockerfile:1

# Keep BUN_VERSION in sync with the package manager listed in docs/RULER.md.
ARG BUN_VERSION=1
ARG NGINX_VERSION=1.28

FROM oven/bun:${BUN_VERSION}-slim AS base
WORKDIR /app
# WORKDIR creates /app as root; the `bun` user installs dependencies and runs the dev server here.
RUN chown bun:bun /app

# All dependencies (build and dev tooling), cached while the manifests do not change.
FROM base AS deps
USER bun
COPY --chown=bun:bun package.json bun.lock ./
RUN bun install --frozen-lockfile

# Local development: the sources are bind-mounted by compose.override.yaml, Vite watches them and
# forwards /api and /leitor to the api container, so the browser stays on a single origin.
# Port inside the container: deliberately uncommon; keep it in sync with vite.config.ts and nginx.conf.
FROM deps AS dev
ENV NODE_ENV=development
COPY --chown=bun:bun . .
EXPOSE 38301
# The image has no curl, so use Bun's built-in fetch.
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["bun", "-e", "fetch('http://127.0.0.1:38301/').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["bun", "run", "dev", "--host", "0.0.0.0"]

# Type check and production build. VITE_* values are public: they are written into the bundle.
FROM deps AS build
ARG VITE_API_BASE_URL=/api/v1
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
COPY --chown=bun:bun . .
RUN bun run build

# Final image: only the static bundle and nginx, running as a non-root user.
FROM nginxinc/nginx-unprivileged:${NGINX_VERSION}-alpine AS runtime
COPY nginx.conf /etc/nginx/nginx.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 38301
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["wget", "-q", "--spider", "http://127.0.0.1:38301/healthz"]
