FROM node:22-alpine

WORKDIR /app

# Install dependencies first for better layer caching
COPY package.json package-lock.json ./
RUN npm ci --legacy-peer-deps

# Copy application source and environment configuration
COPY . .

ARG VITE_ENVIRONMENT=production
ENV VITE_ENVIRONMENT=$VITE_ENVIRONMENT

RUN npx vite build

EXPOSE 3010

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3010/ >/dev/null || exit 1

CMD ["npx", "vite", "preview", "--host", "0.0.0.0", "--port", "3010"]
