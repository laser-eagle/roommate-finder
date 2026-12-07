# GeoIP

GeoIP is an internal NestJS service that resolves public IPv4 and IPv6 addresses against a local DB-IP City Lite database. Gateway selects the visitor's address and calls `roommate.v1.GeoIpService/Lookup` over Connect with a signed Gateway service context. The browser contract is documented in the [Gateway README](../gateway/README.md#geoip).

## Run locally

The development stack starts GeoIP on `127.0.0.1:3123` and supplies its signing key, public key registry, and Authorization URL. The standalone default port is 3023. Set `GEOIP_RPC_URL` on Gateway to the service origin when running on a different host or port.

Install DB-IP City Lite on the GeoIP host before starting the service. The following command installs the December 2026 release in `services/geoip/data/dbip-city.mmdb`. Set `GEOIP_DATABASE_PATH` on GeoIP to use another file. [DB-IP City Lite releases](https://db-ip.com/db/download/ip-to-city-lite)

```sh
pnpm --filter geoip geoip:update 2026-12 a7403d07372b8165fa2012ad9fb8ef6aea0b4a1e
```

When migrating an existing Gateway installation, move its City Lite MMDB into the GeoIP data directory or set `GEOIP_DATABASE_PATH` in the GeoIP environment to the existing file.

For a monthly refresh, use the release month and published **MMDB SHA1SUM**. The updater verifies the uncompressed file before replacing the installed copy. Restart GeoIP to load the new data.

## Lookup behavior

The RPC accepts an address in the request body. A match contains a two-letter country code and optional English region and city names. An ineligible or unmapped address produces a response with the location field absent. An unreadable database produces Connect `unavailable` for a public address. Gateway maps that failure to HTTP 503.

Pages that use the estimates must credit the provider. [IP Geolocation by DB-IP](https://db-ip.com) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
