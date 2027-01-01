# Whitlock app image. Built on the server by deploy/deploy.sh.
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# Loads the case library (docs/CASE-LIBRARY.md). Built only when a load is started: the app's own build skips it.
# lbzip2 unpacks the court files with every core it is given.
FROM node:22-slim AS cases
RUN apt-get update && apt-get install -y --no-install-recommends lbzip2 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app/.next/standalone/node_modules ./node_modules
COPY --from=build /app/scripts ./scripts
USER node
ENTRYPOINT ["node", "scripts/load-cases.ts"]

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 STORAGE_DIR=/data/storage
RUN addgroup -S app && adduser -S app -G app && mkdir -p /data/storage && chown -R app:app /data
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY --from=build /app/db ./db
COPY --from=build /app/scripts ./scripts
USER app
EXPOSE 3000
# Node 22 runs the TypeScript migration script directly (type stripping).
# exec: the server gets the stop signal itself, so it can hand its running jobs back (stopCleanly in lib/jobs.ts).
ENV NEXT_MANUAL_SIG_HANDLE=true
CMD ["sh", "-c", "node scripts/migrate.ts && exec node server.js"]
