#!/bin/sh
set -eu
./node_modules/.bin/prisma db push --skip-generate --schema ./libraries/nestjs-libraries/src/database/prisma/schema.prisma
nginx
exec pm2-runtime start /app/ecosystem.config.js
