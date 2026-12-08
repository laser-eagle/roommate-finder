FROM node:24.21.0-bookworm-slim AS build
WORKDIR /app
ENV CI=true
RUN npm install --global pnpm@12.21.0
COPY . .
RUN --mount=type=cache,target=/pnpm/store \
    pnpm install --store-dir=/pnpm/store --frozen-lockfile --ignore-scripts \
    && pnpm build \
    && pnpm --filter web test \
    && pnpm install --store-dir=/pnpm/store --prod --offline --frozen-lockfile --ignore-scripts

# Workspace links resolve from the shared library's real path. Supply its Nest
# peers from Gateway's locked production dependencies after removing dev tools.
RUN mkdir -p packages/service-runtime/node_modules/@nestjs \
    && for peer in common core; do \
         ln -sfn "/app/services/gateway/node_modules/@nestjs/$peer" "packages/service-runtime/node_modules/@nestjs/$peer"; \
       done \
    && node --input-type=module -e "await import('./packages/service-runtime/dist/actor-auth.module.js')"

FROM node:24.21.0-bookworm-slim
ARG REVISION
LABEL org.opencontainers.image.revision=$REVISION
WORKDIR /app
COPY --from=build /app /app
RUN test ${#REVISION} -eq 40 && printf '%s\n' "$REVISION" > services/web/dist/revision.txt
ENV NODE_ENV=production
USER node
