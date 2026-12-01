# Installation

## Prerequisites
Node 22, pnpm 9+, PostgreSQL 15+ + PostGIS, (optional Docker), JDK17 + Android SDK (Android), macOS+Xcode (iOS local).

## Setup
```bash
pnpm install
cp .env.example .env
# start PostgreSQL+PostGIS (docker compose up -d db) OR local cluster; set DATABASE_URL
pnpm db:migrate && pnpm db:seed
```
No real secrets in repo; `.env.example` placeholders. `JWT_SECRET` required in production.

## Run
```bash
pnpm server:dev          # :4000
pnpm web:dev             # :3000
pnpm mobile:start
pnpm --filter @ewn/worker dev
```

## Docker
`docker compose up` (see docker-compose.yml): db, api, worker, web, redis(optional).
