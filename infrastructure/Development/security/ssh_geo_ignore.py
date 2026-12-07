"""Return 1 only when Fail2ban should ban a known non-U.S. SSH source."""
from ipaddress import ip_address
from pathlib import Path
import re
import sys


DATABASE = Path('/var/lib/roommate-vpn/dbip-country.mmdb')


def ignore(source):
    try:
        address = ip_address(source)
        if getattr(address, 'scope_id', None):
            return True
        address = getattr(address, 'ipv4_mapped', None) or address
        if not address.is_global or address.is_multicast:
            return True
        import maxminddb
        with maxminddb.open_database(str(DATABASE)) as database:
            record = database.get(str(address)) or {}
        country_record = record.get('country') if isinstance(record, dict) else None
        country = country_record.get('iso_code') if isinstance(country_record, dict) else None
        return not isinstance(country, str) or re.fullmatch(r'[A-Z]{2}', country) is None or country in {'US', 'ZZ'}
    except (ImportError, OSError, ValueError, RuntimeError):
        return True


if __name__ == '__main__':
    sys.exit(0 if len(sys.argv) != 2 or ignore(sys.argv[1]) else 1)
