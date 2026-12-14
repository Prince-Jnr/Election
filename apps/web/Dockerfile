FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.15.0 --activate
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages ./packages
COPY apps/web ./apps/web

RUN pnpm install --frozen-lockfile --filter @ewn/web...

ARG NEXT_PUBLIC_API_BASE_URL=http://localhost:4000
ARG NEXT_PUBLIC_ADMIN_DEMO_MODE=false
ENV NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL
ENV NEXT_PUBLIC_ADMIN_DEMO_MODE=$NEXT_PUBLIC_ADMIN_DEMO_MODE
ENV NODE_ENV=production

RUN pnpm --filter @ewn/web build

EXPOSE 3000

CMD ["pnpm", "--filter", "@ewn/web", "start"]
