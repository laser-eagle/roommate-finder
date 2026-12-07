FROM node:24.21.0-bookworm-slim

WORKDIR /workspace
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/playwright-browsers

RUN npm install --global pnpm@12.21.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY services/graph/contracts/package.json services/graph/contracts/
COPY services/graph/package.json services/graph/
COPY services/accounts/contracts/package.json services/accounts/contracts/
COPY services/authorization/contracts/package.json services/authorization/contracts/
COPY services/authorization/package.json services/authorization/
COPY services/authentication/contracts/package.json services/authentication/contracts/
COPY services/profiles/contracts/package.json services/profiles/contracts/
COPY packages/service-runtime/package.json packages/service-runtime/
COPY packages/persistence/package.json packages/persistence/
COPY services/accounts/package.json services/accounts/
COPY services/authentication/package.json services/authentication/
COPY services/geoip/contracts/package.json services/geoip/contracts/
COPY services/geoip/package.json services/geoip/
COPY services/gateway/package.json services/gateway/
COPY services/profiles/package.json services/profiles/
COPY services/web/package.json services/web/

RUN pnpm install --frozen-lockfile --ignore-scripts
RUN pnpm exec playwright install --with-deps --only-shell chromium \
    && rm -rf /var/lib/apt/lists/*

COPY . .
RUN pnpm registration:build

ENTRYPOINT ["pnpm", "exec", "playwright", "test", "--config", "infrastructure/Development/registration-e2e/playwright.dev.config.ts"]
