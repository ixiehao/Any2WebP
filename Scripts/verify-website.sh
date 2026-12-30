#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")/.."
if (( $# > 1 )); then
  printf 'Usage: Scripts/verify-website.sh [output-directory]\n' >&2
  exit 1
fi
output="${1:-dist/website}"

python3 -B Scripts/release-metadata.py check
python3 -B Tests/test_release_metadata.py
cargo test --manifest-path website/converter/Cargo.toml --locked
./website/converter/build.sh
node website/build.mjs "$output"
node website/verify.mjs "$output"
