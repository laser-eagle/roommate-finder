"""Write an atomic snapshot of the fields used by the private source review."""
import json
import os
from pathlib import Path
import tempfile

import fail2ban_activity
from security_evidence import CACHE, capture


def main():
    data = capture(fail2ban_activity.snapshot(include_countries=False)["events"])
    with tempfile.NamedTemporaryFile(mode="w", dir=CACHE.parent, encoding="utf-8", delete=False) as output:
        path = Path(output.name)
        try:
            json.dump(data, output, ensure_ascii=False)
            output.close()
            os.replace(path, CACHE)
        finally:
            path.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
