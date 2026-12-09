FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install

COPY . .

# Where the Next.js server proxies /api/* (the browser never calls FastAPI directly).
# Rewrites are fixed at build time, so this must be a build argument.
ARG API_PROXY_TARGET=http://backend:8000
ENV API_PROXY_TARGET=$API_PROXY_TARGET

RUN npm run build

EXPOSE 3000

CMD ["npm", "run", "start"]
