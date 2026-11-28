# Local development only; no production deployment or cloud credentials.
FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build
EXPOSE 8787
CMD ["npx","--yes","wrangler@4.86.0","dev","--ip","0.0.0.0","--port","8787","--local"]
