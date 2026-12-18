# syntax=docker/dockerfile:1

# Keep NODE_VERSION in sync with the api (same toolchain for every service).
ARG NODE_VERSION=24

FROM node:${NODE_VERSION}-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS build
COPY . .
RUN npm run build

# The reader is a static bundle, not a long-running container: the api serves it under /leitor/ (spec INF-14).
# This stage holds only the bundle so it can be exported to the host:
#   docker build --target dist --output infra/reader ./reader
FROM scratch AS dist
COPY --from=build /app/dist/ /
