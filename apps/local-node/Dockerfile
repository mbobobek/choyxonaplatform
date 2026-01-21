FROM node:20-bookworm

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@9.0.0 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages ./packages
COPY apps/local-node/package.json apps/local-node/tsconfig.json ./apps/local-node/

RUN pnpm install --filter local-node... --filter @shared-types... --filter @shared-utils... --filter @shared-config...

COPY apps/local-node ./apps/local-node

WORKDIR /app/apps/local-node

EXPOSE 4000

CMD ["pnpm", "start"]
