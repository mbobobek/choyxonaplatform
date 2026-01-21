FROM node:20-bookworm

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@9.0.0 --activate

ARG DATABASE_URL="postgresql://postgres:postgres@postgres:5432/choyxona_cloud?schema=public"
ENV DATABASE_URL=${DATABASE_URL}

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages ./packages
COPY apps/cloud-api/package.json apps/cloud-api/tsconfig.json ./apps/cloud-api/
COPY apps/cloud-api/prisma ./apps/cloud-api/prisma

RUN pnpm install --filter cloud-api... --filter @shared-types... --filter @shared-utils... --filter @shared-config... --prod=false --ignore-scripts=false

COPY . .

WORKDIR /app/apps/cloud-api

RUN pnpm exec prisma generate --schema /app/apps/cloud-api/prisma/schema.prisma

WORKDIR /app
RUN pnpm -w --filter cloud-api build

EXPOSE 3000

CMD ["node", "apps/cloud-api/dist/main.js"]
