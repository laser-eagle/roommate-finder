FROM dxflrs/garage:v2.6.0 AS garage
FROM node:24-alpine
RUN apk add --no-cache bash wireguard-tools iproute2 ca-certificates
COPY --from=garage /garage /usr/local/bin/garage
WORKDIR /app
COPY src/ ./src/
COPY web/ ./web/
ENV STORAGE_AGENT_STATE=/var/lib/roommate/state STORAGE_AGENT_VOLUME=/var/lib/roommate/data
RUN mkdir -p "$STORAGE_AGENT_STATE" "$STORAGE_AGENT_VOLUME"
VOLUME ["/var/lib/roommate/state", "/var/lib/roommate/data"]
EXPOSE 3911
ENTRYPOINT ["node", "src/container.mjs"]
