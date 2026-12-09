FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json ./package.json
COPY apps/web/package.json ./apps/web/package.json
COPY apps/api/package.json ./apps/api/package.json
COPY apps/worker/package.json ./apps/worker/package.json
RUN npm install
COPY apps/api ./apps/api
RUN npx prisma generate --schema apps/api/prisma/schema.prisma
RUN npm run build --workspace @kelira/api
ENV NODE_ENV=production
CMD ["sh","-c","npx prisma migrate deploy --schema apps/api/prisma/schema.prisma && npm run start --workspace @kelira/api"]
