#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")/.."
for script in Scripts/*.sh; do bash -n "$script"; done
python3 -B Scripts/release-metadata.py check
python3 -B Tests/test_release_metadata.py
python3 -B Tests/test_ci_scope.py
python3 -B Tests/test_watch_ci.py
