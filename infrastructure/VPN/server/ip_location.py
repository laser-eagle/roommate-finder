"""Look up location and network estimates without sending addresses off the server."""
from contextlib import ExitStack
from ipaddress import ip_address
from pathlib import Path


DATABASES = Path("/var/lib/roommate-vpn")


def open_reader(stack, tier):
    try:
        import maxminddb
        return stack.enter_context(maxminddb.open_database(str(DATABASES / f"dbip-{tier}.mmdb")))
    except (ImportError, OSError, ValueError, RuntimeError):
        return None


def record(reader, source):
    try:
        return (reader.get(source) or {}) if reader else {}
    except (OSError, ValueError, RuntimeError):
        return {}


def label(entry):
    name = entry.get("names", {}).get("en")
    return name[:120] if isinstance(name, str) else None


def location(country_record, city_record, network_record):
    country = country_record.get("country", {}).get("iso_code")
    city_country = city_record.get("country", {}).get("iso_code")
    country = country if country != "ZZ" else None
    if country and city_country != country:
        city_record = {}
    elif not country and city_country != "ZZ":
        country = city_country
    regions = city_record.get("subdivisions") or [{}]
    network = network_record.get("autonomous_system_organization")
    asn = network_record.get("autonomous_system_number")
    return {
        "country": country,
        "city": label(city_record.get("city", {})),
        "region": label(regions[0]),
        "asn": asn if isinstance(asn, int) and asn > 0 else None,
        "network": network[:140] if isinstance(network, str) else None,
    }


def locations(sources):
    with ExitStack() as stack:
        country, city, asn = (open_reader(stack, tier) for tier in ("country", "city", "asn"))
        results = {}
        for source in set(sources):
            if not source:
                continue
            try:
                address = ip_address(source)
            except ValueError:
                continue
            if address.is_global and not address.is_multicast:
                details = location(record(country, source), record(city, source), record(asn, source))
                if any(details.values()):
                    results[source] = details
        return results
