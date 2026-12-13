# Housing location catalog

The web app ships a local copy of the Overture Maps divisions catalog for housing searches.
It reads small, compressed files from its own web server.
The catalog needs no API key or runtime database.

## Coverage

The catalog includes every named locality in the source for the US, UK, and all 27 EU member states.
It includes US territories with populated places, Åland, and the EU outermost regions.
The importer applies no minimum population.
The catalog includes towns, villages, and hamlets alongside cities.

Neighborhoods use Overture's borough, macrohood, neighborhood, and microhood records.
The importer connects each record to the localities in its source hierarchy.
It also uses shared Wikidata IDs for city boundaries and the London boroughs for Greater London.
Records without a city link cannot supply city-specific suggestions.

The pinned snapshot contains 1,046,963 named localities and 265,210 neighborhood records with a city link.
A neighborhood can belong to multiple nested localities.
The number of neighborhood-to-city pairs differs from the number of source records.

## Rebuild and export

1. Install Python 3.11 or later and PyArrow. The reference build uses PyArrow 23.0.1.
2. Download the [pinned Overture divisions file](https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/release/2026-11-18.0/theme=divisions/type=division/part-00000-042a5a03-8f91-5458-896a-b4ace19097d9-c000.zstd.parquet).
3. From the repository root, run the generator with the path to the downloaded file.

```powershell
python tools/locations/build_catalog.py .temp/overture-division-2026-11-18.0.parquet --export .temp/housing-locations-2026-11-18.0.zip
```

The generator checks the source SHA-256 and writes the web files to `services/web/public/locations/2026-11-18.0`.
The optional ZIP contains `cities.csv`, `neighborhoods.csv`, and the source credits.
Join the two CSV files on `city_id`. Both files use UTF-8.

For a new release, update the release ID and checksum in the generator.
Update the client catalog path, source credits, and counts together.
Run the web tests against the generated files.

The derived database uses ODbL 1.0. Keep the credits with redistributed copies.
See the [source credits](../../services/web/public/locations/sources.html), [Overture divisions guide](https://docs.overturemaps.org/guides/divisions/), and [London borough list](https://www.london.gov.uk/publications/annex-2-inner-and-outer-london-boroughs).
