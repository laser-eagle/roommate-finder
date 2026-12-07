FROM node:24-alpine AS build
WORKDIR /opt/mongo-express
RUN wget -qO /tmp/source.tar.gz https://codeload.github.com/mongo-express/mongo-express/tar.gz/refs/tags/v1.1.0-rc-4 \
    && tar -xzf /tmp/source.tar.gz --strip-components=1 \
    && rm /tmp/source.tar.gz
RUN npm install --include=dev --ignore-scripts --no-audit --no-fund \
    && NODE_OPTIONS=--max-old-space-size=512 npm run build \
    && npm prune --omit=dev --ignore-scripts --no-audit --no-fund \
    && npm cache clean --force

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /opt/mongo-express
COPY --from=build /opt/mongo-express ./
COPY start.cjs ./start.cjs
USER node
EXPOSE 8081
CMD ["node", "start.cjs"]
