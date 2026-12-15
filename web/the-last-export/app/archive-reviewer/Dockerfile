FROM node:22.16.0-alpine3.21
ENV NODE_ENV=production
WORKDIR /srv/archive-reviewer
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY server.js ./server.js
USER node
EXPOSE 8091
CMD ["node", "server.js"]
