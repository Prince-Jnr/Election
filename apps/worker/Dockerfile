FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.15.0 --activate
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages ./packages
COPY apps/worker ./apps/worker

RUN pnpm install --frozen-lockfile --filter @ewn/worker...
RUN pnpm --filter @ewn/worker build

ENV NODE_ENV=production

CMD ["pnpm", "--filter", "@ewn/worker", "start"]
