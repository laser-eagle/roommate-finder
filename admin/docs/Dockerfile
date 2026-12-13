FROM node:24-alpine AS builder
WORKDIR /repository/admin/docs
COPY admin/docs/package.json ./
RUN npm install --no-package-lock --no-audit --no-fund --ignore-scripts
COPY . /repository/
RUN npm run build

FROM nginxinc/nginx-unprivileged:stable-alpine
COPY admin/docs/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /repository/admin/docs/dist /srv/docs
EXPOSE 8080
