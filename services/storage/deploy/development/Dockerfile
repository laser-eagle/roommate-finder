FROM node:24-alpine
RUN apk add --no-cache wireguard-tools-wg iproute2 iptables openssl
WORKDIR /hub
COPY start.sh proxy.mjs ./
RUN sed -i 's/\r$//' start.sh
ENTRYPOINT ["sh", "/hub/start.sh"]
