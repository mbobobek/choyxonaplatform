FROM node:20-bookworm AS build

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@9.0.0 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/admin-web/package.json ./apps/admin-web/package.json

RUN pnpm install --frozen-lockfile --filter admin-web...

COPY apps/admin-web ./apps/admin-web

ARG VITE_API_URL=""
ARG VITE_API_BASE_URL=""
ARG VITE_ADMIN_TOKEN=""
ARG VITE_TENANT_CODE=""
ARG VITE_TENANT_ID=""
ARG VITE_VENUE_ID=""
ARG VITE_CUSTOMER_URL=""
ARG VITE_ASSETS_BASE_URL=""

ENV VITE_API_URL=${VITE_API_URL}
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
ENV VITE_ADMIN_TOKEN=${VITE_ADMIN_TOKEN}
ENV VITE_TENANT_CODE=${VITE_TENANT_CODE}
ENV VITE_TENANT_ID=${VITE_TENANT_ID}
ENV VITE_VENUE_ID=${VITE_VENUE_ID}
ENV VITE_CUSTOMER_URL=${VITE_CUSTOMER_URL}
ENV VITE_ASSETS_BASE_URL=${VITE_ASSETS_BASE_URL}

RUN pnpm -w --filter admin-web build

FROM caddy:2.8-alpine

WORKDIR /srv

COPY --from=build /app/apps/admin-web/dist /srv

RUN printf "%s\n" \
  ":8080 {" \
  "    root * /srv" \
  "    encode zstd gzip" \
  "    try_files {path} /index.html" \
  "    file_server" \
  "}" > /etc/caddy/Caddyfile

EXPOSE 8080
