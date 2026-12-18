"""Reject a shipping binary containing the configured source or Cargo path."""

from pathlib import Path
import sys


def path_variants(value):
    for path in (value, str(Path(value).resolve())):
        for separator in ("/", "\\"):
            normalized = path.replace("/", separator).replace("\\", separator)
            if normalized.rstrip(separator):
                yield normalized.rstrip(separator)


def main():
    if len(sys.argv) < 3:
        sys.exit("Usage: check-build-paths.py BINARY PRIVATE_PREFIX [...]")
    binary = Path(sys.argv[1])
    data = binary.read_bytes().lower()
    for value in sys.argv[2:]:
        for prefix in path_variants(value):
            for encoding in ("utf-8", "utf-16le"):
                if prefix.encode(encoding).lower() in data:
                    sys.exit(f"{binary.name} contains a build-machine path.")


if __name__ == "__main__":
    main()
