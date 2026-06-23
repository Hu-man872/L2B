# ── Build stage ──────────────────────────────────────────────
FROM node:20-slim AS build

WORKDIR /app

# Install OpenSSL for Prisma
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

# Install dependencies
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Copy source code
COPY prisma ./prisma
COPY server ./server
COPY public ./public
COPY client-seed.js ./

# Generate Prisma client
RUN npx prisma generate

# ── Runtime stage ────────────────────────────────────────────
FROM node:20-slim

WORKDIR /app

RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

# Copy from build stage
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/server ./server
COPY --from=build /app/public ./public
COPY --from=build /app/client-seed.js ./
COPY --from=build /app/package.json ./
COPY start.sh ./

RUN chmod +x start.sh

ENV NODE_ENV=production
ENV PORT=8080

EXPOSE 8080

CMD ["./start.sh"]
