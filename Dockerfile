# Stage 1: Build
FROM node:20-alpine AS builder

WORKDIR /app

# Install build dependencies for native modules (better-sqlite3)
RUN apk add --no-cache python3 make g++

# Copy package files
COPY package*.json ./

# Install all dependencies (including devDependencies for build)
RUN npm ci

# Copy source code
COPY . .

# Build client and server
RUN npm run build

# Stage 2: Production
FROM node:20-alpine AS production

WORKDIR /app

# Install runtime dependencies for better-sqlite3
RUN apk add --no-cache python3 make g++

# Copy package files
COPY package*.json ./

# Install production dependencies only
RUN npm ci --only=production && \
    # Rebuild better-sqlite3 for this platform
    npm rebuild better-sqlite3 && \
    # Clean up build tools to reduce image size
    apk del python3 make g++ && \
    rm -rf /root/.npm /tmp/*

# Copy built artifacts from builder
COPY --from=builder /app/dist ./dist

# Copy assets (team logos, etc.)
COPY --from=builder /app/attached_assets ./attached_assets

# Copy drizzle config for migrations
COPY --from=builder /app/drizzle.config.ts ./
COPY --from=builder /app/server/db ./server/db

# Create data directory for SQLite
RUN mkdir -p /app/data && chown -R node:node /app/data

# Create logs directory
RUN mkdir -p /app/logs && chown -R node:node /app/logs

# Use non-root user
USER node

# Expose the app port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:3000/api/health || exit 1

# Start the application
CMD ["node", "dist/server/index.js"]
