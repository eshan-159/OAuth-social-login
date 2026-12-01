# Build context: repository root (needs db/migrations).
FROM node:22-alpine AS builder
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci
COPY server/ ./
RUN npm run build

FROM node:22-alpine AS runner
ENV NODE_ENV=production
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=builder /app/server/dist ./dist
COPY db/migrations /app/db/migrations
ENV MIGRATIONS_DIR=/app/db/migrations
USER node
EXPOSE 4000
CMD ["node", "dist/index.js"]
