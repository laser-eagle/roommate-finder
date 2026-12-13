# Gateway persistence

The [ERD](../../_design/gateway.erd.md) defines no owned domain database.
This service has an empty schema manifest. External context entities must not become local tables.
