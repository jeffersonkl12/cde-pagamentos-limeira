# syntax=docker/dockerfile:1

# Keep NODE_VERSION in sync with the runtime listed in docs/RULER.md.
ARG NODE_VERSION=24

FROM node:${NODE_VERSION}-slim AS base
WORKDIR /app
# WORKDIR creates /app as root; the dev container (user `node`) must be able to create /app/dist.
RUN chown node:node /app
# Port inside the container: deliberately uncommon so it does not collide with other stacks.
ENV PORT=38201
# Writable volume for uploaded files (ADR 0001). Created here so a new named volume inherits node ownership.
RUN mkdir -p /data/files && chown node:node /data/files

# Inherited by every stage, so `docker compose up --wait` also waits for the dev container.
# Liveness probe on GET /health. The image has no curl, so use Node's built-in fetch.
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT ?? 38201) + '/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

# All dependencies (build and dev tooling), cached while the manifests do not change.
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# Local development: source is bind-mounted by compose.override.yaml, Nest watches it.
FROM deps AS dev
ENV NODE_ENV=development
COPY . .
USER node
EXPOSE 38201
CMD ["npm", "run", "start:dev"]

FROM deps AS build
COPY . .
RUN npm run build

# Runtime dependencies only.
FROM base AS prod-deps
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Final image: compiled output and production dependencies, running as a non-root user.
FROM base AS runtime
ENV NODE_ENV=production
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
USER node
EXPOSE 38201
CMD ["node", "dist/main.js"]
