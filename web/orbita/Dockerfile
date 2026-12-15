FROM node:20-alpine

WORKDIR /app
RUN apk add --no-cache tini

COPY app/package.json app/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY app/server.js ./
COPY app/src ./src
COPY app/public ./public
COPY app/scripts ./scripts
COPY app/entrypoint.sh ./entrypoint.sh
RUN mkdir -p /app/secret /data && chmod +x ./entrypoint.sh ./scripts/*.sh

ENV NODE_ENV=production PORT=8080
EXPOSE 8080

ENTRYPOINT ["/sbin/tini", "--", "/app/entrypoint.sh"]
