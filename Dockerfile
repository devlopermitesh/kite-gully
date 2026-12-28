# The game server only. The client ships inside the Android app.
FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY shared/package.json shared/
COPY server/package.json server/
RUN npm ci --omit=dev --workspace server
COPY shared/src shared/src
COPY server/src server/src
USER node
CMD ["node", "server/src/index.ts"]
