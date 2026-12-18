#!/bin/sh
set -eu

npm run migrate:deploy
if [ "${NODE_ENV:-development}" = "production" ]; then
  if [ -n "${SEED_ADMIN_EMAIL:-}" ] || [ -n "${SEED_ADMIN_PASSWORD:-}" ]; then
    npm run seed:admin
  fi
elif [ "$(node docker-database-state.cjs)" = "empty" ]; then
  npm run seed
fi
exec npm start
