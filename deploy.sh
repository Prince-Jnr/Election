#!/usr/bin/env bash
set -euo pipefail

# One-command deployment for any server/VPS with Docker or Podman.
# Usage: ./deploy.sh

if [ ! -f .env ]; then
  cp .env.example .env
fi

# Generate strong JWT_SECRET automatically if placeholder is still present
if grep -q "replace-with-long-random-secret" .env; then
  SECRET=$(openssl rand -hex 32 2>/dev/null || node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  sed -i "s|JWT_SECRET=.*|JWT_SECRET=${SECRET}|" .env
  echo "[deploy] Generated strong JWT_SECRET in .env"
fi

if command -v docker >/dev/null 2>&1; then
  docker compose up -d --build
elif command -v podman >/dev/null 2>&1; then
  podman compose up -d --build
else
  echo "Neither docker nor podman is installed."
  exit 1
fi

echo "[deploy] SEMS is starting. Database migrations and roles run automatically on API boot."
echo "[deploy] Web: http://localhost:3000 | API: http://localhost:4000/api/v1/system/health"
