FROM node:22-alpine AS build

ENV DATABASE_URL=mysql://bmos:bmos@localhost:3306/bmos
WORKDIR /app

COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json
COPY .npmrc ./.npmrc
RUN npm ci

COPY backend ./backend
RUN npx prisma generate --schema backend/prisma/schema.prisma
RUN npm run build --workspace=bmos-backend

FROM build AS production-deps
RUN npm prune --omit=dev

FROM node:22-alpine AS runtime

ENV NODE_ENV=production
WORKDIR /app

RUN apk add --no-cache ffmpeg

COPY --from=production-deps /app/node_modules ./node_modules
COPY backend/package.json ./backend/package.json
COPY --from=build /app/backend/dist ./backend/dist
COPY --from=build /app/backend/prisma ./backend/prisma

WORKDIR /app/backend
RUN mkdir -p uploads recordings && chown node:node uploads recordings
USER node

EXPOSE 5000
CMD ["node", "dist/server.js"]
