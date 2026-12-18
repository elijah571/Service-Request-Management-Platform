#!/bin/sh
set -eu

npm run migrate:deploy
if [ "$(node docker-database-state.cjs)" = "empty" ]; then
  npm run seed
fi
exec npm start
