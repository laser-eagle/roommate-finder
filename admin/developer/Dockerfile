FROM python:3.13-slim-bookworm

RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY admin/developer/server.py admin/developer/tls.py admin/developer/index.html admin/developer/developer.js ./admin/developer/
COPY admin/developer/local_proxy.py admin/developer/neo4j_proxy.py ./admin/developer/
COPY admin/developer/graph_map.py admin/developer/graph.html admin/developer/graph.css admin/developer/graph.js admin/developer/graph-layout.js ./admin/developer/
COPY packages/mongo-express-gateway/roommate_mongo_gateway ./packages/mongo-express-gateway/roommate_mongo_gateway/
COPY admin/panel/admin.css admin/panel/traces.js ./admin/panel/
COPY admin/panel/storage.html admin/panel/storage.css admin/panel/storage.js ./admin/panel/
COPY infrastructure/VPN/server/storage_panel.py ./infrastructure/VPN/server/
COPY infrastructure/VPN/server/request_traces.py infrastructure/VPN/server/registration_traces.py ./infrastructure/VPN/server/
USER 1000:1000
EXPOSE 9091 9080
CMD ["python", "admin/developer/server.py"]
