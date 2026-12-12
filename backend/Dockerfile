FROM node:24-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
COPY migrations ./migrations

RUN npm run build

CMD ["sh", "-c", "npm run migrate:up && npm run seed:admin && npm start"]
