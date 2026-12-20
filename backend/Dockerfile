# VentrixCarros Admin API (Node.js + Express + Prisma/MySQL)
FROM node:22-slim

# Prisma's query engine needs OpenSSL.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install dependencies first so Docker can cache this layer.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm install --no-save prisma@6.19.3

# Copy the app and generate the Prisma client.
COPY . .
RUN npx prisma generate && chown -R node:node /app

ENV NODE_ENV=production
ENV PORT=5001
EXPOSE 5001

# Run as a non-root user.
USER node

# The main project owns the database. setup-db only creates the admin's
# Interview table if it is missing, so it is safe on every start.
# Never run "prisma migrate" or "db push" here.
CMD ["sh", "-c", "node scripts/setup-db.js && node server.js"]
