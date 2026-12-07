"""Extract the housing search catalog from Overture Maps divisions (Python 3.11+, PyArrow)."""

import argparse
from collections import Counter, defaultdict
import csv
import gzip
import hashlib
import io
import json
from pathlib import Path
import sqlite3
import tempfile
import unicodedata
import zipfile

import pyarrow.dataset as ds


RELEASE = "2026-11-18.0"
SOURCE_SHA256 = "79aaaa2d150336110d825675fa89c8c8531aa7a5f61db5c89ff6828c4a34c9a4"
COUNTRIES = {
    "US": "USA", "GB": "UK", "AT": "Austria", "BE": "Belgium", "BG": "Bulgaria",
    "HR": "Croatia", "CY": "Cyprus", "CZ": "Czechia", "DK": "Denmark", "EE": "Estonia",
    "FI": "Finland", "FR": "France", "DE": "Germany", "GR": "Greece", "HU": "Hungary",
    "IE": "Ireland", "IT": "Italy", "LV": "Latvia", "LT": "Lithuania", "LU": "Luxembourg",
    "MT": "Malta", "NL": "Netherlands", "PL": "Poland", "PT": "Portugal", "RO": "Romania",
    "SK": "Slovakia", "SI": "Slovenia", "ES": "Spain", "SE": "Sweden",
    "AX": "Åland", "GF": "French Guiana", "GP": "Guadeloupe", "MQ": "Martinique",
    "MF": "Saint Martin", "RE": "Réunion", "YT": "Mayotte", "PR": "Puerto Rico",
    "GU": "Guam", "AS": "American Samoa", "MP": "Northern Mariana Islands", "VI": "US Virgin Islands",
}
HOODS = ["borough", "macrohood", "neighborhood", "microhood"]
# Overture models the Greater London boroughs as counties under England.
LONDON_BOROUGHS = set((
    "Barking and Dagenham|Barnet|Bexley|Brent|Bromley|Camden|City of London|Croydon|Ealing|"
    "Enfield|Greenwich|Hackney|Hammersmith and Fulham|Haringey|Harrow|Havering|Hillingdon|"
    "Hounslow|Islington|Kensington and Chelsea|Kingston upon Thames|Lambeth|Lewisham|Merton|"
    "Newham|Redbridge|Richmond upon Thames|Southwark|Sutton|Tower Hamlets|Waltham Forest|"
    "Wandsworth|Westminster"
).split("|"))
FOLD = str.maketrans({"ł": "l", "ø": "o", "ß": "ss", "æ": "ae", "œ": "oe", "đ": "d", "ð": "d"})


def search_key(name):
    decomposed = unicodedata.normalize("NFKD", name.lower().translate(FOLD))
    return " ".join("".join(c for c in decomposed if not unicodedata.category(c).startswith("M")).split())


def records(dataset, kinds, columns):
    area = ds.field("country").isin(list(COUNTRIES))
    for batch in dataset.to_batches(columns=columns, filter=area & ds.field("subtype").isin(kinds),
                                    batch_size=4096, batch_readahead=2):
        yield from batch.to_pylist()


def place_names(row):
    names = row["names"] or {}
    primary = (names.get("primary") or "").strip()
    english = dict(names.get("common") or []).get("en") or primary
    return primary, english.strip()


def write_json(path, data):
    content = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
    path.write_bytes(gzip.compress(content, compresslevel=6, mtime=0))


def import_cities(db, dataset):
    db.execute("""CREATE TABLE city(id TEXT PRIMARY KEY, country, name, english, area, district,
                   coords, rank INTEGER, wiki)""")
    counts = Counter()
    columns = ["id", "names", "country", "region", "hierarchies", "class", "wikidata", "population", "bbox"]
    for row in records(dataset, ["locality"], columns):
        name, english = place_names(row)
        if not name:
            continue
        hierarchy = {p["subtype"]: p["name"] for p in row["hierarchies"][0][:-1]}
        country = row["country"]
        region = hierarchy.get("region", "")
        if country == "US" and row["region"]:
            area = row["region"].removeprefix("US-")
        else:
            area = ", ".join(dict.fromkeys(filter(None, [region, COUNTRIES[country]])))
        district = hierarchy.get("county") or hierarchy.get("localadmin") or ""
        bbox = row["bbox"]
        coords = f"{bbox['ymin']:.4f}° / {bbox['xmin']:.4f}°"
        rank = row["population"] or {"city": 10000, "town": 1000, "village": 100}.get(row["class"], 0)
        db.execute("INSERT INTO city VALUES(?,?,?,?,?,?,?,?,?)",
                   (row["id"], country, name, english, area, district, coords, rank, row["wikidata"]))
        counts[country] += 1
    if set(counts) != set(COUNTRIES):
        raise ValueError(f"Missing localities for {set(COUNTRIES) - set(counts)}")
    return counts


def index_names(db):
    db.create_function("fold", 1, search_key, deterministic=True)
    db.execute("""CREATE TABLE labels AS
        WITH groups AS (
          SELECT *, count(*) OVER (PARTITION BY name, area) AS duplicates,
            count(*) OVER (PARTITION BY name, area, district) AS same_district FROM city
        )
        SELECT *, name || ', ' ||
          CASE WHEN duplicates > 1 AND district NOT IN ('', name, area) THEN district || ', ' ELSE '' END ||
          CASE WHEN duplicates > 1 AND same_district > 1 THEN coords || ', ' ELSE '' END ||
          area AS label FROM groups""")
    db.execute("""CREATE TABLE entry AS SELECT fold(name) AS key, id, label, rank, country FROM labels
        UNION ALL SELECT fold(english), id, label, rank, country FROM labels
        WHERE fold(english) <> fold(name)""")
    db.execute("CREATE INDEX by_name ON entry(key, rank DESC, label, id)")


def export_cities(db, output):
    # Keep exact names together so a region-qualified lookup always reads one page.
    starts, page = [], []
    for row in db.execute("SELECT key,id,label,rank,country FROM entry ORDER BY key,rank DESC,label,id"):
        if len(page) >= 3072 and page[-1][0] != row[0]:
            write_json(output / f"cities-{len(starts)}.gz", page)
            starts.append(page[0][0])
            page = []
        page.append(row)
    if page:
        write_json(output / f"cities-{len(starts)}.gz", page)
        starts.append(page[0][0])

    # Pre-rank prefixes crossing a page boundary, including very broad one-letter searches.
    prefixes = {key[:n] for key in starts[1:] for n in range(1, len(key) + 1)}
    buckets = defaultdict(dict)
    for prefix in sorted(prefixes):
        rows = db.execute("""SELECT key,id,label,rank,country FROM entry
            WHERE key >= ? AND key < ? ORDER BY (key = ?) DESC, rank DESC, label, id""",
                          (prefix, prefix + chr(0x10ffff), prefix))
        best = {}
        for row in rows:
            best.setdefault(row[1], row)
            if len(best) == 10:
                break
        buckets[ord(prefix[0]) % 32][prefix] = list(best.values())
    for index, data in buckets.items():
        write_json(output / f"prefixes-{index}.gz", data)
    return starts


def export_neighborhoods(db, dataset, output):
    cities = {(country, wiki): city for country, wiki, city in db.execute(
        "SELECT country,wiki,id FROM city WHERE wiki IS NOT NULL AND rank >= 10000 ORDER BY rank,id")}
    scopes = {}
    for row in records(dataset, ["region", "county", "localadmin"], ["id", "country", "names", "wikidata", "subtype"]):
        city_id = cities.get((row["country"], row["wikidata"]))
        name, _ = place_names(row)
        if row["country"] == "GB" and row["subtype"] == "county" and name in LONDON_BOROUGHS:
            city_id = cities["GB", "Q84"]
        if city_id:
            scopes[row["id"]] = city_id
    db.execute("CREATE TABLE hood(city, name, english, PRIMARY KEY(city,name,english)) WITHOUT ROWID")
    counts = Counter()
    for row in records(dataset, HOODS, ["country", "names", "hierarchies"]):
        name, english = place_names(row)
        if not name:
            continue
        parents = set()
        for hierarchy in row["hierarchies"]:
            for part in hierarchy[:-1]:
                if part["subtype"] == "locality":
                    parents.add(part["division_id"])
                if part["division_id"] in scopes:
                    parents.add(scopes[part["division_id"]])
        if parents:
            counts[row["country"]] += 1
            db.executemany("INSERT OR IGNORE INTO hood VALUES(?,?,?)", [(p, name, english) for p in parents])
    buckets = defaultdict(lambda: defaultdict(list))
    for city, name, english in db.execute("SELECT city,name,english FROM hood ORDER BY city,name,english"):
        buckets[int(city[:2], 16)][city].append(name if name == english else [name, english])
    for i in range(256):
        write_json(output / f"neighborhoods-{i}.gz", buckets[i])
    return counts


def export_csv(db, path, credits):
    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for filename, query in [
            ("cities.csv", """SELECT id AS city_id, country AS country_code, name, english AS english_name,
                              district, label AS search_label FROM labels ORDER BY country,name,id"""),
            ("neighborhoods.csv", """SELECT hood.city AS city_id, city.country AS country_code,
                                     hood.name, hood.english AS english_name
                                     FROM hood JOIN city ON city.id=hood.city ORDER BY hood.city,hood.name"""),
        ]:
            cursor = db.execute(query)
            with archive.open(filename, "w") as output, io.TextIOWrapper(output, encoding="utf-8-sig", newline="") as stream:
                writer = csv.writer(stream)
                writer.writerow([column[0] for column in cursor.description])
                writer.writerows(cursor)
        archive.write(credits, "sources.html")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("parquet", type=Path)
    parser.add_argument("--export", type=Path, help="Also write the city and neighborhood lists as zipped CSV files.")
    args = parser.parse_args()
    with args.parquet.open("rb") as source:
        source_hash = hashlib.file_digest(source, "sha256").hexdigest()
    if source_hash != SOURCE_SHA256:
        raise ValueError(f"Expected the Overture {RELEASE} divisions file with SHA-256 {SOURCE_SHA256}")
    dataset = ds.dataset(args.parquet, format="parquet")
    root = Path(__file__).resolve().parents[2]
    target = root / "services/web/public/locations" / RELEASE
    target.parent.mkdir(parents=True, exist_ok=True)
    scratch = root / ".temp"
    scratch.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=scratch) as temp:
        stage = Path(temp)
        output = stage / RELEASE
        output.mkdir()
        db = sqlite3.connect(stage / "work.sqlite")
        try:
            counts = import_cities(db, dataset)
            index_names(db)
            pages = export_cities(db, output)
            hoods = export_neighborhoods(db, dataset, output)
            if args.export:
                export_csv(db, stage / "locations.zip", target.parent / "sources.html")
        finally:
            db.close()
        states = {row["region"].removeprefix("US-"): place_names(row)[0] for row in
                  records(dataset, ["region"], ["country", "region", "names"])
                  if row["country"] == "US" and row["region"]}
        manifest = {"release": RELEASE, "sourceSha256": source_hash, "pages": pages, "states": dict(sorted(states.items())),
                    "countries": dict(sorted(COUNTRIES.items())), "localities": dict(sorted(counts.items())),
                    "neighborhoods": dict(sorted(hoods.items()))}
        (output / "catalog.json").write_text(json.dumps(manifest, ensure_ascii=False), encoding="utf-8")
        target.mkdir(exist_ok=True)
        for file in sorted(output.iterdir(), key=lambda f: f.name == "catalog.json"):
            file.replace(target / file.name)
        if args.export:
            (stage / "locations.zip").replace(args.export)
    print(f"{sum(counts.values()):,} localities and {sum(hoods.values()):,} city-linked neighborhood records")


if __name__ == "__main__":
    main()
