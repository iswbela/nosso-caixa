#!/bin/sh
set -e

# Aplica migrações pendentes (idempotente e seguro com várias réplicas: o Prisma usa lock no banco).
if [ "${SKIP_MIGRATIONS:-false}" != "true" ]; then
  prisma migrate deploy --schema=./prisma/schema.prisma
fi

if [ "${SEED_DEMO:-false}" = "true" ]; then
  node prisma/seed.mjs || true
fi

exec node server.js
